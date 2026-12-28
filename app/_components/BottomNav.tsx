'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import MoreSheet, { type MoreTab } from './MoreSheet'

// 👉 The phone bottom bar (shown ≤768px). Four thumb-size primary tabs + a
//    "More" button that opens the slide-up sheet with everything else, so all
//    10 sections stay reachable on a phone. Keep this in sync with Nav.tsx.
const PRIMARY = [
  { href: '/', label: 'Dashboard', ico: '🏠' },
  { href: '/cash-in', label: 'Cash In', ico: '💰' },
  { href: '/cash-out', label: 'Cash Out', ico: '🧾' },
  { href: '/approvals', label: 'Approvals', ico: '🙋' },
]

// Everything not on the bottom bar lives in the More sheet.
const MORE: MoreTab[] = [
  { href: '/billing', label: 'Billing', ico: '🧾' },
  { href: '/costing', label: 'Costing', ico: '🧮' }, // hidden unless `costing` (a password is set, or you are an owner)
  { href: '/claims', label: 'Claims', ico: '💸' },
  { href: '/ecomm-sales', label: 'Ecomm', ico: '🛒' },
  { href: '/shopee-my', label: 'Shopee MY', ico: '🛍️' },
  { href: '/shopee-sg', label: 'Shopee SG', ico: '🛍️' },
  { href: '/tiktok-shop', label: 'TikTok Shop', ico: '🎵' },
  { href: '/website', label: 'Website', ico: '🌐' },
  { href: '/sellers', label: 'Sellers', ico: '🧑‍💼' },
  { href: '/kitchen-services', label: 'Kitchen Services', ico: '🍳' },
  { href: '/offline-channels', label: 'Offline Channels', ico: '🏪' },
  { href: '/leads', label: 'Leads', ico: '🧲' },
  { href: '/customers', label: 'Customers', ico: '🧑‍🤝‍🧑' },
  { href: '/calendar', label: 'Calendar', ico: '📅' },
  { href: '/content', label: 'Content', ico: '📣' },
  { href: '/tasks', label: 'Tasks', ico: '✅' },
  { href: '/roadmap', label: 'Roadmap', ico: '🗺️' },
  { href: '/production', label: 'Production Timeline', ico: '🏭' },
  { href: '/stock', label: 'Stock', ico: '📦' },
  { href: '/social-calendar', label: 'Social Calendar', ico: '📱' },
  { href: '/events-others', label: 'Events / Others', ico: '🎪' },
  { href: '/halal-status', label: 'Halal status', ico: '🕌' },
  { href: '/tiktok-ads', label: 'TikTok Ads', ico: '🎯' },
  { href: '/meta-ads', label: 'Meta Ads', ico: '📘' },
  { href: '/employees', label: 'AI Employees', ico: '🤖' },
  { href: '/vault', label: 'Vault', ico: '🗄️' },
]

export default function BottomNav({ costing }: { costing?: boolean }) {
  const path = usePathname()
  const [moreOpen, setMoreOpen] = useState(false)
  const moreActive = MORE.some(t => t.href === path || path.startsWith(t.href + '/'))
  return (
    <>
      <nav className="bottomnav">
        {PRIMARY.map(t => (
          <Link
            key={t.href}
            href={t.href}
            className={path === t.href ? 'active' : ''}
            onClick={() => setMoreOpen(false)}
          >
            <span className="ico" aria-hidden="true">{t.ico}</span>
            {t.label}
          </Link>
        ))}
        <button
          type="button"
          className={`bn-more${moreActive ? ' active' : ''}`}
          onClick={() => setMoreOpen(v => !v)}
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
        >
          <span className="ico" aria-hidden="true">⋯</span>
          More
        </button>
      </nav>
      <MoreSheet tabs={MORE.filter(t => costing || t.href !== '/costing')} open={moreOpen} onClose={() => setMoreOpen(false)} />
    </>
  )
}
