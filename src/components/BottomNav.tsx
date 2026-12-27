'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { NAV_ITEMS } from '@/components/navItems'

/**
 * Exact-prefix match: `/exploreXYZ` must NOT activate `/explore`. Match
 * either the exact path or an immediate child segment.
 */
function isActivePath(pathname: string, path: string): boolean {
  if (path === '/') return pathname === '/'
  return pathname === path || pathname.startsWith(path + '/')
}

export default function BottomNav() {
  const pathname = usePathname()

  return (
    <nav
      className="on-ink md:hidden fixed bottom-0 left-0 right-0 z-50"
      style={{
        backgroundColor: 'var(--color-ink)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
      }}
      aria-label="Primary"
    >
      <div className="grid grid-cols-5 min-h-16">
        {NAV_ITEMS.map(({ path, label, icon: Icon }) => {
          const active = isActivePath(pathname, path)
          return (
            <Link
              key={path}
              href={path}
              aria-current={active ? 'page' : undefined}
              className="flex flex-col items-center justify-center gap-0.5 text-xs font-semibold"
              style={
                active
                  ? { backgroundColor: 'var(--color-sky)', color: 'var(--color-ink)' }
                  : { color: '#fff' }
              }
            >
              <Icon size={21} strokeWidth={active ? 2.4 : 1.8} aria-hidden="true" />
              {label}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
