'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  AlertCircle,
  Bookmark,
  Check,
  History,
  Loader2,
  LogOut,
  Trash2,
  UserCircle,
} from 'lucide-react'
import type { User } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'
import type { City, Profile, Restaurant } from '@/types/database'
import {
  useCollections,
  useFavorites,
  type Collection,
} from '@/lib/collections'
import ListHeading from '@/components/lists/ListHeading'
import NewListForm from '@/components/lists/NewListForm'
import {
  clearRecentSearches,
  getRecentSearchesCount,
} from '@/components/home/RecentSearches'
// [sweep-2026-05-26-v3 P0-1] EmptyState + sign-in modal for unauthenticated view.
import EmptyState from '@/components/EmptyState'
import PageHeader from '@/components/PageHeader'
import RestaurantCard from '@/components/RestaurantCard'
import { openSignInModal } from '@/components/auth/SignInModalHost'

/**
 * `/profile` — the user's personal home.
 *
 * Per product direction (2026-04-19), the profile page should ONLY ever
 * show two things:
 *   1. Lists — the restaurants the user has saved, and any lists
 *      they've created.
 *   2. Settings   — account settings (display name, email, username,
 *      home city, creative mode, sign out).
 *
 * Everything social/public (bio, avatar galleries, activity feeds,
 * other-user view) has been moved out of this page. The public view
 * of another user still lives at `/profile/[id]`.
 */

type TabKey = 'collections' | 'settings'

export default function ProfilePage() {
  const router = useRouter()
  const supabase = useMemo(() => createClient(), [])

  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<TabKey>('collections')

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    router.push('/onboarding')
    router.refresh()
  }

  useEffect(() => {
    let active = true
    ;(async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession()
      if (!session) {
        if (active) {
          setUser(null)
          setLoading(false)
        }
        return
      }
      // Explicit columns (not '*') — the API role's SELECT on profiles.email
      // is revoked (PII; email lives in auth.users / the session), so '*'
      // would 403 on the email column. Own email comes from session.user.
      const { data } = await supabase
        .from('profiles')
        .select('id, username, display_name, bio, avatar_url, is_critic, created_at, updated_at, creative_mode_enabled, home_city, onboarding_completed, favorite_cities, favorite_cuisines')
        .eq('id', session.user.id)
        .single()
      if (!active) return
      setUser(session.user)
      // `data` omits `email` (revoked from the API role); email is never read
      // off the profile row (own email comes from session.user), so the cast
      // is safe.
      if (data) setProfile(data as Profile)
      setLoading(false)
    })()
    return () => {
      active = false
    }
  }, [supabase])

  if (loading) {
    return (
      <div
        className="flex items-center justify-center min-h-[60vh]"
        style={{ backgroundColor: 'var(--color-background)' }}
      >
        <Loader2 className="animate-spin" size={24} style={{ color: 'var(--color-primary)' }} />
      </div>
    )
  }

  // Middleware should prevent this from being reachable, but render a
  // graceful fallback anyway in case a user hits the page mid-logout.
  // [sweep-2026-05-26-v3 P0-1] Replaced bare sentence with EmptyState so
  // the page is never a dead end — primary CTA opens sign-in modal,
  // secondary CTA links to sign-up flow.
  if (!user) {
    return (
      <>
      <PageHeader title="Your profile" />
      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-10 lg:py-14">
        <EmptyState
          icon={UserCircle}
          title="Sign in to see your profile"
          description="Save restaurants, make lists, and set your home city so your homepage shows the right spots."
          ctaText="Sign in"
          onCtaClick={() => openSignInModal({ mode: 'signin', redirectTo: '/profile' })}
          secondaryCtaText="Create an account"
          onSecondaryCtaClick={() => openSignInModal({ mode: 'signup', redirectTo: '/profile' })}
        />
      </div>
      </>
    )
  }

  return (
    <>
      <PageHeader title={profile?.display_name || profile?.username || 'Your profile'}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex" role="tablist">
            <TabButton
              active={tab === 'collections'}
              onClick={() => setTab('collections')}
              label="Lists"
            />
            <TabButton
              active={tab === 'settings'}
              onClick={() => setTab('settings')}
              label="Settings"
            />
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-2 min-h-[44px] font-semibold underline underline-offset-4"
          >
            <LogOut size={18} aria-hidden="true" />
            Sign out
          </button>
        </div>
      </PageHeader>
      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-10 lg:py-14">
        {tab === 'collections' ? (
          <CollectionsPanel />
        ) : (
          <SettingsPanel
            user={user}
            profile={profile}
            onProfileChange={setProfile}
            onSignOut={handleSignOut}
          />
        )}
      </div>
    </>
  )
}

/* ---------- Tab button ---------- */

function TabButton({
  active,
  onClick,
  label,
}: {
  active: boolean
  onClick: () => void
  label: string
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className="px-5 min-h-[44px] font-semibold border-2 -ml-0.5 first:ml-0 border-[var(--color-ink)]"
      style={active ? { backgroundColor: 'var(--color-ink)', color: '#fff' } : undefined}
    >
      {label}
    </button>
  )
}

/* ---------- Collections panel ---------- */

function CollectionsPanel() {
  const supabase = useMemo(() => createClient(), [])
  const favorites = useFavorites()
  const collections = useCollections()

  const [restaurantsById, setRestaurantsById] = useState<Record<string, Restaurant>>(
    {}
  )

  // Every id referenced anywhere in favorites + any collection — fetch
  // once and cache by id so the render loop stays O(1) per lookup.
  const allIds = useMemo(() => {
    const set = new Set<string>(favorites)
    for (const c of collections) for (const id of c.restaurantIds) set.add(id)
    return Array.from(set)
  }, [favorites, collections])

  useEffect(() => {
    if (allIds.length === 0) return
    let active = true
    ;(async () => {
      const { data } = await supabase
        .from('restaurants')
        .select('*')
        .in('id', allIds)
      if (!active || !data) return
      const next: Record<string, Restaurant> = {}
      for (const r of data as Restaurant[]) next[r.id] = r
      setRestaurantsById(next)
    })()
    return () => {
      active = false
    }
  }, [allIds, supabase])

  const isEmpty = favorites.length === 0 && collections.length === 0

  if (isEmpty) {
    return (
      <div
        className="text-center p-10"
        style={{
          backgroundColor: 'var(--color-surface)',
          border: '1px solid var(--color-border)',
        }}
      >
        <Bookmark
          size={28}
          className="mx-auto mb-4"
          style={{ color: 'var(--color-primary)' }}
        />
        <h2
          className="text-xl mb-2"
        >
          Nothing saved yet
        </h2>
        <p
          className="text-sm mb-6 max-w-sm mx-auto"
          style={{
            color: 'var(--color-text-secondary)',
          }}
        >
          Tap the bookmark on any restaurant to save it here.
        </p>
        <Link
          href="/discover"
          className="inline-block px-6 min-h-[48px] text-base font-semibold text-white transition-opacity hover:opacity-90"
          style={{
            backgroundColor: 'var(--color-action)',
            fontWeight: 500,
          }}
        >
          Start exploring
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <p
          className="text-xs"
          style={{
            color: 'var(--color-text-secondary)',
            fontWeight: 500,
          }}
        >
          {(() => {
            // One "list" per named collection, plus the implicit Favorites
            // list when it has any saves. Single pluralized count.
            const listCount = collections.length + (favorites.length > 0 ? 1 : 0)
            return `${listCount} ${listCount === 1 ? 'list' : 'lists'}`
          })()}
        </p>

        <NewListForm />
      </div>

      {/* Favorites always first */}
      {favorites.length > 0 && (
        <CollectionSection
          restaurantIds={favorites}
          restaurantsById={restaurantsById}
        />
      )}

      {/* Custom collections */}
      {collections.map((c) => (
        <CollectionSection
          key={c.id}
          list={c}
          restaurantIds={c.restaurantIds}
          restaurantsById={restaurantsById}
        />
      ))}
    </div>
  )
}

function CollectionSection({
  list,
  restaurantIds,
  restaurantsById,
}: {
  /** The named list, or nothing for saved restaurants. */
  list?: Collection
  restaurantIds: string[]
  restaurantsById: Record<string, Restaurant>
}) {
  const items = restaurantIds
    .map((rid) => restaurantsById[rid])
    .filter((r): r is Restaurant => !!r)

  return (
    <section>
      {list ? (
        <ListHeading list={list} />
      ) : (
        <h2
          className="text-lg font-semibold mb-3"
        >
          Saved
        </h2>
      )}

      {items.length === 0 ? (
        <p
          className="text-xs italic p-4 "
          style={{
            color: 'var(--color-text-secondary)',
            backgroundColor: 'var(--color-surface)',
            border: '1px dashed var(--color-border)',
          }}
        >
          Nothing here yet. Use the list button on any restaurant to add it.
        </p>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((r) => (
            <RestaurantCard key={r.id} restaurant={r} />
          ))}
        </div>
      )}
    </section>
  )
}

/* ---------- Settings panel ---------- */

function SettingsPanel({
  user,
  profile,
  onProfileChange,
  onSignOut,
}: {
  user: User
  profile: Profile | null
  onProfileChange: (p: Profile) => void
  onSignOut: () => Promise<void>
}) {
  const supabase = useMemo(() => createClient(), [])
  const [displayName, setDisplayName] = useState(profile?.display_name ?? '')
  const [homeCity, setHomeCity] = useState(profile?.home_city ?? '')
  const [cities, setCities] = useState<City[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [recentCount, setRecentCount] = useState(0)
  const [recentCleared, setRecentCleared] = useState(false)

  // Keep the recent-searches count in sync with whatever the rest of the
  // app does. The Settings panel is mounted for the whole profile page
  // lifetime, so storage events fired elsewhere (or by our clear button)
  // should update the counter in real time.
  useEffect(() => {
    if (typeof window === 'undefined') return
    const sync = () => setRecentCount(getRecentSearchesCount())
    sync()
    window.addEventListener('storage', sync)
    window.addEventListener('gastronome:recent-searches', sync)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener('gastronome:recent-searches', sync)
    }
  }, [])

  const handleClearRecent = () => {
    clearRecentSearches()
    setRecentCleared(true)
    window.setTimeout(() => setRecentCleared(false), 2000)
  }

  useEffect(() => {
    let active = true
    ;(async () => {
      const { data } = await supabase
        .from('cities')
        .select('*')
        .eq('is_active', true)
        .order('name')
      if (active) setCities(data ?? [])
    })()
    return () => {
      active = false
    }
  }, [supabase])

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSuccess('')
    const trimmed = displayName.trim()
    if (trimmed.length < 2) {
      setError('Display name must be at least 2 characters')
      return
    }
    setSaving(true)
    try {
      const updates = {
        display_name: trimmed,
        home_city: homeCity || null,
        favorite_cities: homeCity ? [homeCity] : [],
        updated_at: new Date().toISOString(),
      }
      const { data, error: updateError } = await supabase
        .from('profiles')
        .update(updates)
        // Explicit columns (not '*') — SELECT on profiles.email is revoked from
        // the API role (PII), so '*' would 403 on the email column and fail the
        // whole save. email is never read off the row.
        .select('id, username, display_name, bio, avatar_url, is_critic, created_at, updated_at, creative_mode_enabled, home_city, onboarding_completed, favorite_cities, favorite_cuisines')
        .eq('id', user.id)
        .single()
      if (updateError) {
        setError('Failed to update settings: ' + updateError.message)
        return
      }
      if (data) onProfileChange(data as Profile)
      setSuccess('Settings saved')
      window.setTimeout(() => setSuccess(''), 2500)
    } catch {
      setError('An unexpected error occurred')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      {error && (
        <div
          className="p-3 border text-sm flex items-start gap-2"
          style={{
            backgroundColor: '#fdf2f2',
            borderColor: '#f5c2c2',
            color: '#9c2a2a',
          }}
        >
          <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
          <p>{error}</p>
        </div>
      )}
      {success && (
        <div
          className="p-3 border text-sm"
          style={{
            backgroundColor: '#f0f7f2',
            borderColor: '#c6ddd1',
            color: '#2d6b4d',
          }}
        >
          {success}
        </div>
      )}

      <section
        className="p-6 space-y-5"
        style={{
          backgroundColor: 'var(--color-surface)',
          border: '1px solid var(--color-border)',
        }}
      >
        <h2
          className="text-xs" style={{ color: 'var(--color-text-secondary)', fontWeight: 500, }}
        >
          Account
        </h2>

        <Field label="Display name">
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            required
            maxLength={50}
            style={inputStyle}
            className="w-full px-4 py-2.5 outline-none"
          />
        </Field>

        <Field label="Username">
          <input
            type="text"
            value={profile?.username ?? ''}
            disabled
            style={{ ...inputStyle, backgroundColor: 'var(--color-background)', opacity: 0.7 }}
            className="w-full px-4 py-2.5 cursor-not-allowed"
          />
          <Hint>Cannot be changed</Hint>
        </Field>

        <Field label="Email">
          <input
            type="email"
            value={user.email ?? profile?.email ?? ''}
            disabled
            style={{ ...inputStyle, backgroundColor: 'var(--color-background)', opacity: 0.7 }}
            className="w-full px-4 py-2.5 cursor-not-allowed"
          />
          <Hint>Cannot be changed</Hint>
        </Field>
      </section>

      <section
        className="p-6 space-y-5"
        style={{
          backgroundColor: 'var(--color-surface)',
          border: '1px solid var(--color-border)',
        }}
      >
        <h2
          className="text-xs" style={{ color: 'var(--color-text-secondary)', fontWeight: 500, }}
        >
          Preferences
        </h2>

        <Field label="Home city">
          <select
            value={homeCity}
            onChange={(e) => setHomeCity(e.target.value)}
            style={inputStyle}
            className="w-full px-4 py-2.5 outline-none"
          >
            <option value="">— No home city —</option>
            {cities.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
          <Hint>Drives your homepage defaults.</Hint>
        </Field>

        <div className="flex items-center justify-between gap-4 pt-1">
          <div>
            <p
              className="text-sm mb-1 flex items-center gap-1.5"
              style={{
                color: 'var(--color-text)',
                fontWeight: 500,
              }}
            >
              <History size={14} />
              Recent searches
            </p>
            <p
              className="text-xs"
              style={{
                color: 'var(--color-text-secondary)',
              }}
            >
              {recentCount === 0
                ? 'No recent searches saved.'
                : `${recentCount} recent ${recentCount === 1 ? 'search' : 'searches'} stored on this device.`}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClearRecent}
            disabled={recentCount === 0}
            className="inline-flex items-center gap-2 px-4 min-h-[48px] text-base font-semibold transition-colors hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
            style={{
              fontWeight: 500,
              color: 'var(--color-text)',
              border: '1px solid var(--color-border)',
            }}
          >
            {recentCleared ? <Check size={14} /> : <Trash2 size={14} />}
            {recentCleared ? 'Cleared' : 'Clear'}
          </button>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-2 px-5 min-h-[48px] text-base font-semibold transition-colors hover:bg-gray-50"
          style={{
            fontWeight: 500,
            color: '#9c2a2a',
            border: '1px solid var(--color-border)',
          }}
        >
          <LogOut size={14} />
          Sign out
        </button>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-8 min-h-[48px] text-base font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
          style={{
            backgroundColor: 'var(--color-action)',
            fontWeight: 500,
          }}
        >
          {saving && <Loader2 size={14} className="animate-spin" />}
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </div>
    </form>
  )
}

/* ---------- small primitives ---------- */

const inputStyle: React.CSSProperties = {
  backgroundColor: 'var(--color-background)',
  border: '1px solid var(--color-border)',
  borderRadius: '2px',
  color: 'var(--color-text)',
  // 16px minimum prevents iOS Safari zoom-on-focus (same convention as
  // the waitlist + reset-password inputs). At 14px, focusing any settings
  // field auto-zoomed the viewport and left the page horizontally pannable.
  fontSize: '16px',
}

function Field({
  label,
  children,
}: {
  label: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <label className="block">
      <span
        className="block text-xs mb-1.5"
        style={{
          color: 'var(--color-text-secondary)',
          fontWeight: 500,
        }}
      >
        {label}
      </span>
      {children}
    </label>
  )
}

function Hint({ children }: { children: React.ReactNode }) {
  return (
    <p
      className="text-xs mt-1.5"
      style={{
        color: 'var(--color-text-secondary)',
      }}
    >
      {children}
    </p>
  )
}
