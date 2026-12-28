'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

// 👉 The desktop sidebar tabs, grouped under micro-cap section labels.
//    Adding a tab? Add ONE line to the right group here, add the SAME tab to
//    BottomNav.tsx (bottom bar or the More sheet, so it shows on phones too),
//    and create app/<name>/page.tsx.
//    See docs/add-a-tab-prompt.md for the copy-paste prompt that does all three.
export const NAV_GROUPS: { label: string; tabs: { href: string; label: string }[] }[] = [
  { label: 'Overview', tabs: [
    { href: '/', label: 'Dashboard' },
  ] },
  // Money = the two whole-business totals. Sales = where that money came from,
  // one channel per tab. Keeping them apart stops a channel tab from reading
  // like a peer of the totals it is a slice of.
  { label: 'Money', tabs: [
    { href: '/cash-in', label: 'Cash In' },
    { href: '/cash-out', label: 'Cash Out' },
    { href: '/billing', label: 'Billing' },
    { href: '/costing', label: 'Costing' }, // hidden unless `costing` (a password is set, or you are an owner)
    { href: '/claims', label: 'Claims' },
  ] },
  { label: 'Sales', tabs: [
    { href: '/ecomm-sales', label: 'Ecomm' },
    { href: '/shopee-my', label: 'Shopee MY' },
    { href: '/shopee-sg', label: 'Shopee SG' },
    { href: '/tiktok-shop', label: 'TikTok Shop' },
    { href: '/website', label: 'Website' },
    { href: '/sellers', label: 'Sellers' },
    { href: '/kitchen-services', label: 'Kitchen Services' },
    { href: '/offline-channels', label: 'Offline Channels' },
  ] },
  { label: 'Pipeline', tabs: [
    { href: '/leads', label: 'Leads' },
    { href: '/customers', label: 'Customers' },
  ] },
  { label: 'Work', tabs: [
    { href: '/calendar', label: 'Calendar' },
    { href: '/content', label: 'Content' },
    { href: '/tasks', label: 'Tasks' },
    { href: '/roadmap', label: 'Roadmap' },
    { href: '/production', label: 'Production Timeline' },
    { href: '/stock', label: 'Stock' },
    { href: '/social-calendar', label: 'Social Calendar' },
    { href: '/events-others', label: 'Events / Others' },
    { href: '/halal-status', label: 'Halal status' },
  ] },
  { label: 'Marketing', tabs: [
    { href: '/tiktok-ads', label: 'TikTok Ads' },
    { href: '/meta-ads', label: 'Meta Ads' },
  ] },
  { label: 'Robot', tabs: [
    { href: '/approvals', label: 'Approvals' },
    { href: '/employees', label: 'AI Employees' },
    { href: '/vault', label: 'Vault' },
  ] },
]

// Flat list kept for anything that wants every tab in one array.
export const TABS = NAV_GROUPS.flatMap(g => g.tabs)

// `pendingCount` is an optional seam: pass it (from a server component that
// already knows the number) to show the clay 🙋 badge on Approvals. We never
// fetch here — a client nav must stay free of its own server round-trips.
export default function Nav({ pendingCount, costing }: { pendingCount?: number; costing?: boolean }) {
  const path = usePathname()
  return (
    <nav className="nav">
      {NAV_GROUPS.map(group => (
        <div className="nav-group" key={group.label}>
          <p className="nav-label">{group.label}</p>
          {group.tabs.filter(t => costing || t.href !== '/costing').map(t => (
            <Link key={t.href} href={t.href} className={path === t.href ? 'active' : ''}>
              <span>{t.label}</span>
              {t.href === '/approvals' && pendingCount ? (
                <span className="nav-badge" aria-label={`${pendingCount} pending`}>{pendingCount}</span>
              ) : null}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  )
}
