'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { ChevronDown, MapPin, Menu, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useAuthUser } from '@/lib/hooks/useAuthUser'
import { useCity } from '@/lib/hooks/useCity'
import { openSignInModal } from '@/components/auth/SignInModalHost'
import { NAV_ITEMS } from '@/components/navItems'
import Logo from '@/components/Logo'

/**
 * Exact-prefix match: `/exploreXYZ` must NOT activate `/explore`. We
 * match either the exact path or an immediate child segment.
 */
function isActivePath(pathname: string, path: string): boolean {
  if (path === '/') return pathname === '/'
  return pathname === path || pathname.startsWith(path + '/')
}

export default function Navigation() {
  const pathname = usePathname()
  const router = useRouter()
  const [mobileOpen, setMobileOpen] = useState(false)
  const user = useAuthUser()
  const drawerRef = useRef<HTMLDivElement | null>(null)

  // Global city switcher (W0). The hook resolves the active city from the
  // URL ?city= param, then the city cookie, then a
  // default; `setCity` persists and routes to the canonical browse surface.
  const { city, cities, setCity } = useCity()
  const [cityMenuOpen, setCityMenuOpen] = useState(false)
  const cityMenuRef = useRef<HTMLDivElement | null>(null)

  // Close the desktop city dropdown on outside-click / Escape.
  useEffect(() => {
    if (!cityMenuOpen) return
    function onPointer(e: MouseEvent) {
      if (cityMenuRef.current && !cityMenuRef.current.contains(e.target as Node)) {
        setCityMenuOpen(false)
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setCityMenuOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [cityMenuOpen])

  // The dropdown should always include the active city even if the DB list
  // hasn't loaded or omits a custom URL city, so the current selection reads.
  const cityOptions = cities.includes(city) ? cities : [city, ...cities]

  const selectCity = (next: string) => {
    setCityMenuOpen(false)
    setMobileOpen(false)
    setCity(next)
  }

  // NV7 account control: derive a display avatar / initial from the
  // Supabase user. Falls back to the first email character, then a
  // neutral bullet so the circle never renders empty.
  const metadata = (user?.user_metadata ?? {}) as Record<string, unknown>
  const avatarUrl =
    typeof metadata.avatar_url === 'string' ? metadata.avatar_url : undefined
  const displayName =
    (typeof metadata.full_name === 'string' && metadata.full_name) ||
    (typeof metadata.name === 'string' && metadata.name) ||
    user?.email ||
    ''
  const accountInitial = displayName.trim().charAt(0).toUpperCase() || '•'

  // Close mobile menu on route change (React-safe derived-state pattern)
  const [tracked, setTracked] = useState(pathname)
  if (tracked !== pathname) {
    setTracked(pathname)
    if (mobileOpen) setMobileOpen(false)
  }

  // Drawer a11y (TA3): Escape to close + a focus trap so Tab can't escape
  // into the blurred background page (WCAG 2.1.2). Mirrors the trapFocus
  // pattern used in SignInModal.tsx.
  useEffect(() => {
    if (!mobileOpen) return

    // Scroll-lock: the drawer is a fixed overlay, so without this the
    // page behind it keeps scrolling (and on iOS the drawer itself can
    // rubber-band). Mirrors SignInModal's lock/restore pattern.
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function trapFocus(e: KeyboardEvent) {
      if (e.key !== 'Tab') return
      const root = drawerRef.current
      if (!root) return
      const focusable = root.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement as HTMLElement | null
      if (e.shiftKey && active === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && active === last) {
        e.preventDefault()
        first.focus()
      }
    }

    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setMobileOpen(false)
      else trapFocus(e)
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      document.removeEventListener('keydown', onKey)
    }
  }, [mobileOpen])

  const handleLogout = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    setMobileOpen(false)
    router.push('/')
  }

  return (
    <>
      <header
        className="sticky top-0 z-50"
        style={{
          backgroundColor: 'var(--color-sky)',
          // Keep the header clear of the notch / Dynamic Island in iOS
          // standalone mode (viewport-fit: cover is set on layout). This
          // sits on top of the inner row's existing h-16/h-20 height.
          paddingTop: 'env(safe-area-inset-top, 0px)',
        }}
      >
        <div
          className="max-w-7xl mx-auto [--gutter:1.5rem] lg:[--gutter:2rem]"
          style={{
            // Honor the side insets in landscape standalone so the logo
            // and hamburger aren't tucked under the rounded corners.
            paddingLeft: 'max(var(--gutter), env(safe-area-inset-left, 0px))',
            paddingRight: 'max(var(--gutter), env(safe-area-inset-right, 0px))',
          }}
        >
          <div className="flex items-center justify-between h-16 md:h-[72px] gap-6">
            <Link href="/" aria-label="Gastronome home">
              <Logo />
            </Link>

            <nav className="hidden md:flex items-center gap-7 mr-auto pl-3" aria-label="Primary">
              {NAV_ITEMS.map((item) => {
                const active = isActivePath(pathname, item.path)
                return (
                  <Link
                    key={item.path}
                    href={item.path}
                    aria-current={active ? 'page' : undefined}
                    className="py-3 text-base font-semibold decoration-[3px] underline-offset-[6px] hover:underline"
                    style={{ textDecorationLine: active ? 'underline' : undefined }}
                  >
                    {item.label}
                  </Link>
                )
              })}
            </nav>

            <div className="hidden md:flex items-center gap-2">
              <div ref={cityMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setCityMenuOpen((o) => !o)}
                  className="flex items-center gap-1.5 px-3 min-h-[44px] font-semibold"
                  aria-haspopup="listbox"
                  aria-expanded={cityMenuOpen}
                  aria-label={`Change city, current city ${city}`}
                >
                  <MapPin size={18} />
                  {city}
                  <ChevronDown
                    size={14}
                    strokeWidth={1.5}
                    style={{
                      transform: cityMenuOpen ? 'rotate(180deg)' : 'none',
                      transition: 'transform 0.15s',
                    }}
                  />
                </button>
                {cityMenuOpen && (
                  <div
                    role="listbox"
                    aria-label="Cities"
                    className="absolute right-0 mt-1 w-48 max-h-80 overflow-y-auto py-1 z-50"
                    style={{
                      backgroundColor: 'var(--color-surface)',
                      border: '2px solid var(--color-ink)',
                    }}
                  >
                    {cityOptions.map((name) => {
                      const selected = name === city
                      return (
                        <button
                          key={name}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onClick={() => selectCity(name)}
                          className="flex w-full items-center px-4 min-h-[44px] hover:bg-gray-100"
                          style={{
                            fontWeight: selected ? 700 : 400,
                            backgroundColor: selected ? 'var(--color-sky-soft)' : undefined,
                          }}
                        >
                          {name}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>

              {user ? (
                <Link
                  href="/profile"
                  aria-label="Account"
                  aria-current={isActivePath(pathname, '/profile') ? 'page' : undefined}
                  className="flex items-center justify-center w-11 h-11 rounded-full overflow-hidden"
                  style={{
                    backgroundColor: 'var(--color-action)',
                    border: isActivePath(pathname, '/profile')
                      ? '2px solid var(--color-text)'
                      : '2px solid transparent',
                  }}
                >
                  {avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={avatarUrl} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <span
                      className="text-xs font-medium"
                      style={{ color: 'var(--color-on-action)' }}
                    >
                      {accountInitial}
                    </span>
                  )}
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => openSignInModal({ mode: 'signin' })}
                  className="px-5 min-h-[44px] font-semibold action-cta"
                >
                  Sign in
                </button>
              )}
            </div>

            {/* Mobile hamburger */}
            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              className="md:hidden -mr-2.5 w-11 h-11 inline-flex items-center justify-center"
              aria-label="Toggle menu"
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav-drawer"
            >
              {mobileOpen ? (
                <X size={22} style={{ color: 'var(--color-text)' }} />
              ) : (
                <Menu size={22} style={{ color: 'var(--color-text)' }} />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile menu overlay — promoted to a proper dialog so screen
          readers announce it as a modal rather than reading the page
          behind it as inline content. `aria-modal` blocks AT navigation
          outside the dialog; `aria-label` names the dialog explicitly. */}
      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/40"
          onClick={() => setMobileOpen(false)}
          role="presentation"
        >
          <div
            ref={drawerRef}
            id="mobile-nav-drawer"
            className="absolute top-0 right-0 w-72 h-full"
            style={{ backgroundColor: 'var(--color-surface)' }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Site menu"
          >
            <div
              className="flex items-center justify-between p-5"
              style={{ borderBottom: '1px solid var(--color-border)' }}
            >
              <span
                className="text-sm font-medium"
                style={{ color: 'var(--color-text)' }}
              >
                Menu
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="-mr-2 w-11 h-11 inline-flex items-center justify-center"
                aria-label="Close menu"
              >
                <X size={20} style={{ color: 'var(--color-text-secondary)' }} />
              </button>
            </div>

            {/* Mobile city switcher — a labelled native-feel list. Lives
                inside the drawer so its controls stay within the focus
                trap. Selecting a city closes the drawer and routes to the
                canonical /explore?city=<name> surface. */}
            <div
              className="px-5 py-3"
              style={{ borderBottom: '1px solid var(--color-border)' }}
            >
              <div
                className="flex items-center gap-1.5 mb-2"
                style={{ color: 'var(--color-text-secondary)' }}
              >
                <MapPin size={14} strokeWidth={1.5} />
                <span
                  className="text-xs"
                >
                  City
                </span>
              </div>
              <div role="listbox" aria-label="Cities" className="flex flex-wrap gap-1.5">
                {cityOptions.map((name) => {
                  const selected = name === city
                  return (
                    <button
                      key={name}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => selectCity(name)}
                      className="px-3 min-h-[44px] text-sm"
                      style={{
                        fontWeight: selected ? 700 : 400,
                        backgroundColor: selected ? 'var(--color-sky)' : 'transparent',
                        border: `1px solid ${selected ? 'var(--color-ink)' : 'var(--color-border)'}`,
                      }}
                    >
                      {name}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="py-2">
              {NAV_ITEMS.map((item) => {
                const active = isActivePath(pathname, item.path)
                return (
                  <Link
                    key={item.path}
                    href={item.path}
                    aria-current={active ? 'page' : undefined}
                    className="flex items-center px-5 min-h-[48px] text-base"
                    style={{
                      fontWeight: active ? 700 : 500,
                      backgroundColor: active ? 'var(--color-sky-soft)' : undefined,
                    }}
                  >
                    {item.label}
                  </Link>
                )
              })}
            </div>

            <div style={{ borderTop: '1px solid var(--color-border)' }} className="py-3 px-5 space-y-2">
              {user ? (
                <>
                  <Link
                    href="/profile"
                    className="block w-full text-center min-h-[48px] leading-[48px] border-2 text-base font-semibold"
                    style={{
                      borderColor: 'var(--color-ink)',
                      color: 'var(--color-text)',
                    }}
                  >
                    My Profile
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full min-h-[48px] text-base font-semibold text-red-700"
                  >
                    Sign out
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false)
                      openSignInModal({ mode: 'signin' })
                    }}
                    className="block w-full text-center min-h-[48px] leading-[48px] border-2 text-base font-semibold"
                    style={{
                      borderColor: 'var(--color-ink)',
                      color: 'var(--color-text)',
                      backgroundColor: 'transparent',
                    }}
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false)
                      openSignInModal({ mode: 'signup' })
                    }}
                    className="block w-full text-center min-h-[48px] text-base font-semibold"
                    style={{
                      color: 'var(--color-on-action)',
                      backgroundColor: 'var(--color-action)',
                    }}
                  >
                    Sign up
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
