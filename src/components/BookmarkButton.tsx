'use client'

import { useEffect, useRef, useState } from 'react'
import { Bookmark, BookmarkCheck, Check, Plus } from 'lucide-react'
import {
  createCollection,
  toggleFavorite,
  toggleInCollection,
  useCollections,
  useFavorites,
} from '@/lib/collections'
import { createClient } from '@/lib/supabase/client'
import AnchoredLayer from '@/components/AnchoredLayer'
import { openSignInModal } from '@/components/auth/SignInModalHost'
import { recordPositiveEvent } from '@/lib/taste'
import type { User as SupabaseUser } from '@supabase/supabase-js'

interface BookmarkButtonProps {
  restaurantId: string
  /**
   * Presentation variant.
   *   - `hero` (default) — translucent white-on-dark pill matching the
   *     dark hero on the restaurant detail page, sits next to Share.
   *   - `card` — smaller, dark-on-light round icon for restaurant cards.
   */
  variant?: 'hero' | 'card'
  className?: string
  /** Restaurant metadata forwarded to the taste vector on save. */
  tasteHint?: { cuisine: string | null; city: string | null; price_range: number | null; michelin_stars: number | null }
}

/**
 * Bookmark toggle + "save to collection" popover.
 *
 * Primary tap: toggles the flat favorites list (shows up on the home
 * "Your Favorites" rail). A small ▾ affordance opens a popover that
 * lets users drop the restaurant into any named collection, or create
 * a new one inline.
 *
 * State lives in `src/lib/collections.ts`, which syncs it to the account.
 */
export default function BookmarkButton({
  restaurantId,
  variant = 'hero',
  className = '',
  tasteHint,
}: BookmarkButtonProps) {
  const favorites = useFavorites()
  const collections = useCollections()
  const [open, setOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [user, setUser] = useState<SupabaseUser | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [lastAction, setLastAction] = useState<'favorited' | 'unfavorited' | null>(null)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const menuButtonRef = useRef<HTMLButtonElement | null>(null)

  const isFavorite = favorites.includes(restaurantId)

  // Track auth state so Save can show a sign-in prompt instead of silently
  // storing to localStorage when the user isn't logged in.
  useEffect(() => {
    const supabase = createClient()
    let active = true
    supabase.auth.getSession().then(({ data }) => {
      if (active) setUser(data.session?.user ?? null)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_e, session) => {
      if (active) setUser(session?.user ?? null)
    })
    return () => {
      active = false
      // Defensive: if onAuthStateChange's listener is missing or already
      // torn down, don't throw on unmount.
      try {
        listener?.subscription?.unsubscribe?.()
      } catch {
        /* swallow — unmount path */
      }
    }
  }, [])

  // Auto-dismiss toast after 3s (extended from 2s so the Undo button is
  // reachable for keyboard/mobility users without rushing).
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => {
      setToast(null)
      setLastAction(null)
    }, 3000)
    return () => clearTimeout(t)
  }, [toast])

  // Dismiss the popover on outside click / Escape so it behaves like a
  // conventional dropdown. `mousedown` runs before the target element's
  // own click handler so inside-popover clicks aren't lost.
  useEffect(() => {
    if (!open) return
    function onDocMouseDown(e: MouseEvent) {
      const target = e.target as Node
      if (!rootRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      setOpen(false)
      menuButtonRef.current?.focus()
    }
    // The menu sits at the end of the page, so move the keyboard into it.
    menuRef.current?.querySelector<HTMLElement>('[role="checkbox"], input')
      ?.focus({ preventScroll: true })
    document.addEventListener('mousedown', onDocMouseDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const handleToggleFavorite = () => {
    if (!user) {
      openSignInModal({ mode: 'signin' })
      return
    }
    // Track the prior state so the toast can offer one-tap Undo
    // (saving-lists QW: "Add an Undo action to the 2-second save toast").
    const wasFavorite = isFavorite
    const currentCount = favorites.length
    toggleFavorite(restaurantId)
    if (!wasFavorite && tasteHint) recordPositiveEvent(tasteHint)
    setLastAction(wasFavorite ? 'unfavorited' : 'favorited')
    if (wasFavorite) {
      setToast('Removed from saved')
    } else if (currentCount >= 10) {
      // Save went through — lands on the overflow shelf, never blocked.
      setToast('Saved for someday — see your full list in Saved')
    } else {
      setToast('Added to Hit List')
    }
  }

  const handleUndoFavorite = () => {
    toggleFavorite(restaurantId)
    setToast(null)
    setLastAction(null)
  }

  const handleOpenCollections = () => {
    if (!user) {
      openSignInModal({ mode: 'signin' })
      return
    }
    setOpen((v) => !v)
  }

  const handleCreateCollection = () => {
    const trimmed = newName.trim()
    if (!trimmed) {
      setError('Name required')
      return
    }
    if (!user) {
      openSignInModal({ mode: 'signin' })
      return
    }
    try {
      const created = createCollection(trimmed)
      // Auto-add the current restaurant to the newly-made collection —
      // the user clearly wanted it there; skipping the extra click.
      toggleInCollection(created.id, restaurantId)
      setNewName('')
      setError(null)
      // Clear any pending favorite Undo — otherwise a lastAction left over
      // from a favorite toast within the last 3s renders an Undo button on
      // this toast that would wrongly toggle the favorite.
      setLastAction(null)
      setToast(`Added to ${created.name}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create')
    }
  }

  const buttonClass =
    variant === 'hero'
      ? `inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-white/20 backdrop-blur-sm rounded-lg text-xs font-medium text-gray-200 border border-white/10 transition-colors ${
          isFavorite ? 'bg-white/20 text-white' : ''
        }`
      : `inline-flex items-center justify-center w-11 h-11 rounded-full bg-white/90 hover:bg-white shadow-md text-gray-700 transition-colors ${
          isFavorite ? 'text-[var(--color-action)]' : ''
        }`

  const chevronClass =
    variant === 'hero'
      ? 'inline-flex items-center justify-center w-7 py-1.5 bg-white/10 hover:bg-white/20 backdrop-blur-sm rounded-lg text-xs text-gray-200 border border-white/10 transition-colors'
      : 'inline-flex items-center justify-center w-9 h-11 rounded-full bg-white/90 hover:bg-white shadow-md text-gray-700 text-xs transition-colors'

  return (
    <div ref={rootRef} className={`relative inline-flex items-stretch gap-1 ${className}`}>
      <button
        type="button"
        onClick={handleToggleFavorite}
        aria-pressed={isFavorite}
        // Match aria-label to the VISIBLE text ("Save"/"Saved") rather
        // than "Bookmark" — WCAG 2.5.3 Label in Name. Without auth, the
        // click opens the sign-in modal; tell screen readers that too.
        aria-label={
          !user
            ? 'Sign in to save'
            : isFavorite
              ? 'Unsave restaurant'
              : 'Save restaurant'
        }
        title={!user ? 'Sign in to save' : undefined}
        className={buttonClass}
      >
        {isFavorite ? <BookmarkCheck size={14} aria-hidden="true" /> : <Bookmark size={14} aria-hidden="true" />}
        {variant === 'hero' && (isFavorite ? 'Saved' : 'Save')}
      </button>

      <button
        ref={menuButtonRef}
        type="button"
        onClick={handleOpenCollections}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Save to a named list"
        title="Save to a named list"
        className={chevronClass}
      >
        <span aria-hidden="true">▾</span>
      </button>

      {toast && (
        <AnchoredLayer anchor={rootRef}>
        <div
          role="status"
          className="flex items-center gap-3 px-3 py-1.5 rounded-md shadow-lg bg-gray-900 text-white text-xs whitespace-nowrap"
        >
          <span>{toast}</span>
          {lastAction && (
            <button
              type="button"
              onClick={handleUndoFavorite}
              className="text-white/90 hover:text-white font-semibold uppercase tracking-wider underline-offset-2 underline"
              aria-label="Undo"
            >
              Undo
            </button>
          )}
        </div>
        </AnchoredLayer>
      )}

      {open && (
        <AnchoredLayer anchor={rootRef} layerRef={menuRef}>
        <div
          role="dialog"
          aria-label="Add to a list"
          className="w-72 rounded-lg shadow-xl border border-gray-200 bg-white text-gray-900 overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
            <p className="text-xs uppercase tracking-wider font-semibold text-gray-500">
              Add to a list
            </p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close"
              className="-m-2.5 p-2.5 inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-sm text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            >
              ×
            </button>
          </div>

          <div className="max-h-56 overflow-y-auto">
            {collections.length === 0 ? (
              <p className="px-4 py-3 text-sm text-gray-500">
                No lists yet. Name one below.
              </p>
            ) : (
              collections.map((c) => {
                const included = c.restaurantIds.includes(restaurantId)
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="checkbox"
                    aria-checked={included}
                    onClick={() => toggleInCollection(c.id, restaurantId)}
                    className="flex items-center justify-between w-full px-4 py-2.5 text-sm hover:bg-gray-50 transition-colors"
                  >
                    <span className="truncate text-gray-800">{c.name}</span>
                    {included ? (
                      <Check size={16} className="text-[var(--color-action)] flex-shrink-0 ml-3" />
                    ) : (
                      <span className="w-4 h-4 rounded border border-gray-300 flex-shrink-0 ml-3" />
                    )}
                  </button>
                )
              })
            )}
          </div>

          <div className="p-3 border-t border-gray-100 bg-gray-50">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value)
                  if (error) setError(null)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleCreateCollection()
                  }
                }}
                maxLength={80}
                placeholder="New list…"
                aria-label="New list name"
                className="flex-1 px-3 py-2 border border-gray-200 text-sm outline-none focus:border-[var(--color-action)] focus:ring-1 focus:ring-[var(--color-action)]"
                style={{ borderRadius: 'var(--r-input)' }}
              />
              <button
                type="button"
                onClick={handleCreateCollection}
                disabled={!newName.trim()}
                aria-label="Create list"
                className="action-cta inline-flex items-center justify-center w-9 h-9 rounded-md transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Plus size={16} />
              </button>
            </div>
            {error && <p className="mt-1.5 text-xs text-red-600">{error}</p>}
          </div>
        </div>
        </AnchoredLayer>
      )}
    </div>
  )
}
