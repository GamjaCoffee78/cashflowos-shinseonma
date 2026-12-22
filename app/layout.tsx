import './globals.css'
import type { Metadata, Viewport } from 'next'
import Nav from './_components/Nav'
import BottomNav from './_components/BottomNav'
import ConnStatus from './_components/ConnStatus'
import SyncAll from './_components/SyncAll'
import { getPendingCount } from '@/lib/records'
import { lockMode } from '@/lib/session'
import { canSeeCosting } from '@/lib/costing-store'

export const metadata: Metadata = {
  title: 'Okmaya',
  description: 'Your Money Robot — one AI HQ for the whole business.',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'Okmaya', statusBarStyle: 'default' },
  icons: { icon: '/icons/icon-192.png', apple: '/icons/apple-touch-icon.png' },
}

// theme-color drives the phone status-bar tint when installed to the home screen.
export const viewport: Viewport = {
  themeColor: '#FAF7F2',
  width: 'device-width',
  initialScale: 1,
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [pending, costing] = await Promise.all([getPendingCount(), canSeeCosting()])
  return (
    <html lang="en">
      <body>
        <div className="app">
          {/* Desktop sidebar — hidden on phones (BottomNav takes over ≤768px). */}
          <aside className="side">
            <div className="brand"><img className="logo" src="/icons/icon-192.png" alt="" width={24} height={24} style={{ borderRadius: 6, verticalAlign: '-6px' }} /> Okmaya</div>
            {/* 단청 — the temple-eave colour band, in the five cardinal colours. */}
            <div className="dancheong" aria-hidden="true" />
            <Nav pendingCount={pending} costing={costing} />
            <p className="hint">One <code>records</code> table behind every tab. Your robots live in <code>agents/</code>.</p>
            {lockMode() !== 'open' ? <p className="hint"><a href="/api/auth/logout">Sign out</a></p> : null}
          </aside>
          <main className="main">
            {/* The secondary logo — 옥마야 in brush hangul with the OKMAYA badge.
                Top right of every page, opposite the sidebar wordmark. Decorative,
                so it carries an empty alt: a screen reader already announced the
                brand in the sidebar, and hearing it twice helps nobody. */}
            <div className="topmark">
              <img src="/icons/okmaya-secondary.png" alt="" width={230} height={66} />
            </div>
            <ConnStatus />
            <SyncAll />
            {children}
          </main>
        </div>
        {/* Phone bottom bar — hidden on desktop. */}
        <BottomNav costing={costing} />
      </body>
    </html>
  )
}
