'use client'

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

/**
 * Global active-city state for the header switcher (W0).
 *
 * Resolution order for the active city:
 *   1. `?city=` URL param if present (the canonical, shareable source)
 *   2. localStorage key `gastro_city` (sticky across visits)
 *   3. `DEFAULT_CITY` ("New York")
 *
 * The setter persists to localStorage and navigates to the canonical
 * city-filtered browse surface (`/discover?city=<name>`) so every surface
 * stays in sync off the URL. We intentionally key off the URL first: a
 * shared `/discover?city=Chicago` link should win over a stale local
 * preference.
 */
export const CITY_STORAGE_KEY = 'gastro_city'
export const DEFAULT_CITY = 'New York'

export interface UseCity {
  /** The resolved active city name. */
  city: string
  /** Active city names fetched from the `cities` table (may be empty while loading). */
  cities: string[]
  /** Persist + navigate to the chosen city's canonical browse surface. */
  setCity: (next: string) => void
}

/**
 * @param initialCities Optional caller-supplied list of active city names.
 *   When provided we skip the client-side fetch (useful when a server
 *   component already has the list). Otherwise we fetch from `cities`.
 */
function readStoredCity(): string | null {
  try {
    return window.localStorage.getItem(CITY_STORAGE_KEY)?.trim() || null
  } catch {
    return null
  }
}
function readUrlCity(): string | null {
  return new URLSearchParams(window.location.search).get('city')?.trim() || null
}

/** Neither source changes behind our back; setCity() covers in-app changes. */
const subscribeToNothing = () => () => {}
const nullOnServer = () => null

export function useCity(initialCities?: string[]): UseCity {
  const router = useRouter()

  // useSyncExternalStore renders the default city on the server and during
  // hydration, then the visitor's own city. Reading storage in a useState
  // initializer instead made the two renders disagree and React threw the
  // server HTML away. We avoid useSearchParams() because this hook runs in the
  // root-layout <Navigation>, where it would force a client-only bailout.
  const stored = useSyncExternalStore(subscribeToNothing, readStoredCity, nullOnServer)
  const urlCity = useSyncExternalStore(subscribeToNothing, readUrlCity, nullOnServer)
  const [picked, setPicked] = useState<string | null>(null)
  const [cities, setCities] = useState<string[]>(initialCities ?? [])

  // Fetch active cities client-side unless the caller passed a list.
  useEffect(() => {
    if (initialCities && initialCities.length > 0) return
    let active = true
    const supabase = createClient()
    supabase
      .from('cities')
      .select('name')
      .eq('is_active', true)
      .order('restaurant_count', { ascending: false })
      .then(({ data }) => {
        if (active && data) setCities(data.map((c) => c.name))
      })
    return () => {
      active = false
    }
  }, [initialCities])

  const city = picked || urlCity || stored || DEFAULT_CITY

  const setCity = useCallback(
    (next: string) => {
      const trimmed = next.trim()
      if (!trimmed) return
      try {
        window.localStorage.setItem(CITY_STORAGE_KEY, trimmed)
      } catch {
        /* storage blocked; the URL still carries the city */
      }
      setPicked(trimmed)
      router.push(`/discover?city=${encodeURIComponent(trimmed)}`)
    },
    [router]
  )

  return { city, cities, setCity }
}
