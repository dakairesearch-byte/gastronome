'use client'

/**
 * What a search on Discover finds: dishes, restaurants and neighborhoods in the
 * active city. Shown whenever ?q= is set, in either mode.
 */

import { useMemo } from 'react'
import Link from 'next/link'
import { Search } from 'lucide-react'
import MentionBar from '@/components/MentionBar'
import RestaurantRow from '@/components/RestaurantRow'
import SectionHeader from '@/components/SectionHeader'
import { shortDishName } from '@/lib/dishes'
import { describeRestaurant } from '@/lib/restaurant'
import { gastronomeScore } from '@/lib/score'
import RestaurantCard from '@/components/RestaurantCard'
import EmptyState from '@/components/EmptyState'
import { RestaurantCardSkeleton } from '@/components/LoadingSkeleton'
import useDiscoverResults, { RESULT_CAP } from '@/lib/hooks/useDiscoverResults'
import { DEFAULT_FILTERS, type SearchFilters } from '@/lib/discoverFilters'

export default function DiscoverSearchResults({
  query,
  city,
}: {
  query: string
  city: string
}) {
  // City-scoped filter set: everything default except the active city, so the
  // engine searches within the city the user is browsing. (mode 'all' returns
  // both restaurants and dishes.)
  const filters = useMemo<SearchFilters>(
    () => ({ ...DEFAULT_FILTERS, cities: city ? [city] : [] }),
    [city]
  )

  const { restaurants, dishes, neighborhoods, loading, total } = useDiscoverResults({
    filters,
    sort: 'gastronome',
    query,
  })

  // Neighborhood hits: the engine returns the city's full neighborhood facet;
  // we surface only those whose name matches the typed query (case-insensitive
  // substring), capped to a calm handful.
  const neighborhoodHits = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    return neighborhoods.filter((n) => n.toLowerCase().includes(q)).slice(0, 8)
  }, [neighborhoods, query])

  const trimmed = query.trim()

  /* ---------------------------- loading ---------------------------- */
  if (loading) {
    return (
      <div className="space-y-3" aria-busy="true">
        <p className="text-xs" style={{ color: 'var(--color-text-secondary)' }}>
          Searching for &ldquo;{trimmed}&rdquo;…
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <RestaurantCardSkeleton key={i} />
          ))}
        </div>
      </div>
    )
  }

  /* ----------------------------- empty ----------------------------- */
  const hasAny = total > 0 || neighborhoodHits.length > 0
  if (!hasAny) {
    return (
      <EmptyState
        icon={Search}
        title="Nothing matches yet"
        description={`Nothing for “${trimmed}” in ${city}. Try a broader term, or check your spelling.`}
      />
    )
  }

  /* ---------------------------- results ---------------------------- */
  const mostMentions = Math.max(...dishes.map((d) => d.mention_count), 1)
  // "Tacos" is a dish and "Carbone" a restaurant: lead with what matched more.
  const dishesFirst = dishes.length > restaurants.length

  const dishResults = dishes.length > 0 && (
    <section key="dishes">
      <SectionHeader
        title={`Known for ${trimmed.toLowerCase()}`}
        about="Matching dishes, by how often people mention them."
      />
      <ol className="grid lg:grid-cols-2 gap-x-12">
        {dishes.map(({ restaurant, dish_name, mention_count }) => (
          <li key={restaurant.id}>
            <RestaurantRow
              restaurantId={restaurant.id}
              title={shortDishName(dish_name)}
              score={gastronomeScore(restaurant)?.score}
            >
              <p>
                <span className="font-semibold">{restaurant.name}</span>
                <span style={{ color: 'var(--color-text-secondary)' }}>
                  , {describeRestaurant(restaurant)}
                </span>
              </p>
              <MentionBar mentions={mention_count} most={mostMentions} />
            </RestaurantRow>
          </li>
        ))}
      </ol>
    </section>
  )

  const restaurantResults = restaurants.length > 0 && (
    <section key="restaurants">
      <SectionHeader
        title="Restaurants"
        about={
          restaurants.length >= RESULT_CAP
            ? `The first ${RESULT_CAP} with a matching name, cuisine or neighborhood.`
            : 'Matching by name, cuisine or neighborhood, best score first.'
        }
      />
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {restaurants.map((r) => (
          <RestaurantCard key={r.id} restaurant={r} />
        ))}
      </div>
    </section>
  )

  return (
    <div className="grid gap-14">
      {dishesFirst ? [dishResults, restaurantResults] : [restaurantResults, dishResults]}

      {neighborhoodHits.length > 0 && (
        <section>
          <SectionHeader title="Neighborhoods" />
          <ul className="flex flex-wrap gap-2">
            {neighborhoodHits.map((n) => (
              <li key={n}>
                <Link
                  href={`/discover?city=${encodeURIComponent(city)}&q=${encodeURIComponent(n)}`}
                  className="inline-flex items-center min-h-[44px] px-4 font-semibold hover:bg-[var(--color-sky)]"
                  style={{ backgroundColor: 'var(--color-sky-soft)' }}
                >
                  {n}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
