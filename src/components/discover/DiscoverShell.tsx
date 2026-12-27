'use client'

/**
 * /discover — the unified discovery surface (Reformulation v2).
 *
 * This is a THIN, legible shell. The old merged Discover put a List/Map/Grid
 * toggle plus a 3-tier filter stack all on one screen, which was "super hard
 * to follow." This rewrite splits Discover into TWO calm modes behind a single
 * persistent search:
 *
 *   - BROWSE (default) — the legible Top-10 Trending + editorial collections
 *     surface (<DiscoverBrowse>).
 *   - MAP — an interactive map (<DiscoverMapView>).
 *
 * A persistent global search input sits above both modes. The moment the user
 * types a query, search RESULTS take over the body (<DiscoverSearchResults>),
 * regardless of mode, so search is never buried behind a tab.
 *
 * URL is the source of truth (shareable):
 *   ?city=   active city (default: the one picked in the header)
 *   ?q=      free-text search query (when present, search results win)
 *   ?mode=   browse | map (default browse); "dishes" is Browse with the
 *            search box focused, used by the home page's "Search by dish"
 *   plus preset/accolade/cuisine params, preserved so Browse deep-links
 *   (/discover?accolade=michelin_star) keep working.
 *
 * The shell owns ONLY URL state + chrome. Each mode component reads any
 * further state it needs from the URL itself or self-fetches via
 * useDiscoverResults — the shell passes only { city } / { query, city }.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { LayoutGrid, Map as MapIcon, Search, X } from 'lucide-react'
import PageHeader from '@/components/PageHeader'
import DiscoverBrowse from '@/components/discover/DiscoverBrowse'
import DiscoverMapView from '@/components/discover/DiscoverMapView'
import DiscoverSearchResults from '@/components/discover/DiscoverSearchResults'
import DiscoverCollection from '@/components/discover/DiscoverCollection'
import {
  getEditorialCollectionBySlug,
  getEditorialCollectionByFilter,
  type EditorialCollection,
} from '@/lib/collections/editorial'

/* ------------------------------------------------------------------ */
/*  Mode config                                                        */
/* ------------------------------------------------------------------ */

type Mode = 'browse' | 'map'

function parseMode(v: string | null | undefined): Mode {
  return v === 'map' ? 'map' : 'browse'
}

/* ------------------------------------------------------------------ */
/*  Shell                                                              */
/* ------------------------------------------------------------------ */

export default function DiscoverShell({ defaultCity }: { defaultCity: string }) {
  const searchParams = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()

  const city = searchParams.get('city')?.trim() || defaultCity

  const query = searchParams.get('q') ?? ''
  const mode = parseMode(searchParams.get('mode'))

  // Editorial collection deep-link: ?preset=<slug> (Browse cards) or the legacy
  // ?accolade= / ?cuisine= (home Editorial Picks + the /explore→/discover
  // redirect). Resolve to a collection so the shell renders the actual filtered
  // list + CollectionHeader instead of bouncing to the unfiltered Browse view.
  const preset = searchParams.get('preset')
  const accolade = searchParams.get('accolade')
  const cuisineParam = searchParams.get('cuisine')?.trim() || null
  // Cuisines without a canonical collection (e.g. the home page's
  // ?cuisine=French / ?cuisine=Sandwiches tiles) previously resolved to
  // null and dead-ended on the unfiltered Browse view. Synthesize a
  // minimal cuisine collection so the deep-link still lands on the
  // filtered list it advertised.
  const fallbackCuisineCollection: EditorialCollection | null = cuisineParam
    ? {
        slug: `cuisine-${cuisineParam.toLowerCase()}`,
        title: cuisineParam,
        description: `${cuisineParam} restaurants in this city.`,
        longDescription: `${cuisineParam} restaurants in this city, ranked by Gastronome Score.`,
        curator: 'Gastronome',
        eyebrow: 'GASTRONOME EDITORIAL',
        brand: 'gastronome',
        rankBasis: 'Ranked by Gastronome Score',
        preserveOrder: false,
        filter: { kind: 'cuisine', value: cuisineParam },
      }
    : null
  const collection =
    (preset ? getEditorialCollectionBySlug(preset) : null) ??
    getEditorialCollectionByFilter({ accolade, cuisine: cuisineParam }) ??
    fallbackCuisineCollection

  // What is typed shows at once; the URL, and with it the results, follow
  // after a short pause. A query arriving from outside (back button, a link)
  // replaces the text.
  const [draft, setDraft] = useState(query)
  const [shownQuery, setShownQuery] = useState(query)
  if (query !== shownQuery) {
    setShownQuery(query)
    if (query !== draft.trim()) setDraft(query)
  }
  const typingTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(typingTimer.current), [])

  /**
   * Change some URL params and keep the rest. Null or empty deletes one.
   * Replaces the history entry, so typing doesn't fill up the back button.
   */
  const patchParams = useCallback(
    (patch: Record<string, string | null>) => {
      // Any pending search update is older than this change.
      clearTimeout(typingTimer.current)
      const next = new URLSearchParams(window.location.search)
      for (const [k, v] of Object.entries(patch)) {
        if (v == null || v === '') next.delete(k)
        else next.set(k, v)
      }
      const str = next.toString()
      router.replace(str ? `${pathname}?${str}` : pathname, { scroll: false })
    },
    [router, pathname]
  )

  const handleType = (text: string) => {
    setDraft(text)
    clearTimeout(typingTimer.current)
    typingTimer.current = setTimeout(() => patchParams({ q: text.trim() || null }), 250)
  }

  const clearQuery = useCallback(() => {
    setDraft('')
    patchParams({ q: null })
  }, [patchParams])

  const searchInputRef = useRef<HTMLInputElement>(null)
  const startInSearch = searchParams.get('mode') === 'dishes'
  useEffect(() => {
    if (startInSearch) searchInputRef.current?.focus()
  }, [startInSearch])

  const searching = query.trim().length > 0

  return (
    <>
      <PageHeader title={`Discover ${city}`}>
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault()
            patchParams({ q: draft.trim() || null })
          }}
          className="relative max-w-2xl"
        >
          <Search
            size={20}
            aria-hidden="true"
            className="absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <input
            ref={searchInputRef}
            type="search"
            inputMode="search"
            enterKeyHint="search"
            value={draft}
            onChange={(e) => handleType(e.target.value)}
            placeholder="Dish, restaurant or area"
            aria-label="Search dishes, restaurants and neighborhoods"
            className="w-full pl-12 pr-12 h-14"
            style={{ backgroundColor: 'var(--color-surface)' }}
          />
          {draft && (
            <button
              type="button"
              onClick={clearQuery}
              aria-label="Clear search"
              className="absolute right-1 top-1/2 -translate-y-1/2 w-12 h-12 inline-flex items-center justify-center"
            >
              <X size={20} aria-hidden="true" />
            </button>
          )}
        </form>

        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
          <div className="inline-flex" role="group" aria-label="Show as">
            {(
              [
                { key: 'browse', label: 'Browse', Icon: LayoutGrid },
                { key: 'map', label: 'Map', Icon: MapIcon },
              ] as const
            ).map(({ key, label, Icon }) => {
              const active = !searching && !collection && mode === key
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  aria-label={`${label} mode`}
                  onClick={() => {
                    // One change to the URL, so the parts can't overwrite each other.
                    setDraft('')
                    patchParams({
                      q: null,
                      preset: null,
                      accolade: null,
                      cuisine: null,
                      mode: key === 'browse' ? null : key,
                    })
                  }}
                  className="inline-flex items-center gap-2 px-4 min-h-[44px] font-semibold border-2 -ml-0.5 first:ml-0 border-[var(--color-ink)]"
                  style={active ? { backgroundColor: 'var(--color-ink)', color: '#fff' } : undefined}
                >
                  <Icon size={18} aria-hidden="true" />
                  {label}
                </button>
              )
            })}
          </div>
          {(searching || collection) && (
            <button
              type="button"
              onClick={() => {
                setDraft('')
                patchParams({ q: null, preset: null, accolade: null, cuisine: null })
              }}
              className="min-h-[44px] font-semibold underline underline-offset-4"
            >
              {searching ? 'Clear search' : 'Close this list'}
            </button>
          )}
        </div>
      </PageHeader>

      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-10 lg:py-14">
        {/* Body — render priority: search query > collection deep-link >
            map mode > browse (default). */}
        {searching ? (
          <DiscoverSearchResults query={query} city={city} />
        ) : collection ? (
          <DiscoverCollection collection={collection} city={city} />
        ) : mode === 'map' ? (
          <DiscoverMapView city={city} />
        ) : (
          <DiscoverBrowse city={city} />
        )}
      </div>
    </>
  )
}

/** The header alone, shown while the page loads. */
export function DiscoverShellFallback() {
  return <PageHeader title="Discover" />
}
