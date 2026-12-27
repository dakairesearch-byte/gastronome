'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useFavorites } from '@/lib/collections'
import type { Restaurant } from '@/types/database'
import RestaurantCard from '@/components/RestaurantCard'
import SectionHeader from '@/components/SectionHeader'

/**
 * "Your Favorites" section — client component.
 *
 * The favorites list itself lives in `src/lib/collections.ts` so the
 * detail page's `BookmarkButton` and this rail share one store. The
 * `useFavorites` hook wraps `useSyncExternalStore` so SSR and the
 * first client render agree on an empty list — real data flows in
 * after the store subscription fires, avoiding the hydration flash.
 */

export default function FavoritesSection() {
  const ids = useFavorites()
  const [restaurants, setRestaurants] = useState<Restaurant[]>([])
  const [loading, setLoading] = useState(true)

  // `ids` is a stable reference from the store until favorites change,
  // so keying the effect on the JSON form avoids re-fetching on every
  // re-render while still reacting when the list actually changes.
  const key = ids.slice(0, 6).join(',')

  useEffect(() => {
    let cancelled = false
    async function load() {
      const sliceIds = ids.slice(0, 6)
      if (sliceIds.length === 0) {
        if (!cancelled) {
          setRestaurants([])
          setLoading(false)
        }
        return
      }
      setLoading(true)
      const supabase = createClient()
      const { data, error } = await supabase
        .from('restaurants')
        .select('*')
        .in('id', sliceIds)
      if (cancelled) return
      if (error) {
        console.error('FavoritesSection load failed:', error)
        setRestaurants([])
        setLoading(false)
        return
      }
      // Supabase returns rows in arbitrary order; re-order to match the
      // stored favorite sequence so the user's most-recent favorite
      // renders first.
      const byId = new Map((data ?? []).map((r) => [r.id, r as Restaurant]))
      const ordered: Restaurant[] = []
      for (const id of sliceIds) {
        const row = byId.get(id)
        if (row) ordered.push(row)
      }
      setRestaurants(ordered)
      setLoading(false)
    }
    load()
    return () => {
      cancelled = true
    }
  }, [key, ids])

  if (loading || restaurants.length === 0) return null

  return (
    <section>
      <SectionHeader title="Saved" about="The last six you saved." />
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {restaurants.map((r) => (
          <RestaurantCard key={r.id} restaurant={r} />
        ))}
      </div>
    </section>
  )
}
