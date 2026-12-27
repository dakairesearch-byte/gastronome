'use client'

import RestaurantCard from '@/components/RestaurantCard'
import { logFeedEvent } from '@/lib/impressions'
import { recordPositiveEvent } from '@/lib/taste'
import type { Restaurant } from '@/types/database'

interface RailCardProps {
  restaurant: Restaurant
  /** The rail's key, e.g. "trending" or "city-best". */
  surface: string
  /** 0-based position in the rail, for weighing impressions. */
  position: number
}

/** A restaurant card in a home rail. Also records opens and taste. */
export default function RailCard({ restaurant, surface, position }: RailCardProps) {
  const taste = {
    cuisine: restaurant.cuisine,
    city: restaurant.city,
    price_range: restaurant.price_range,
    michelin_stars: restaurant.michelin_stars,
  }
  return (
    // RailImpressionTracker looks for this attribute.
    <div data-rail-card className="h-full">
      <RestaurantCard
        restaurant={restaurant}
        variant="hero"
        tasteHint={taste}
        onOpen={() => {
          logFeedEvent({ surface, position, restaurantId: restaurant.id, event: 'click' })
          recordPositiveEvent(taste)
        }}
      />
    </div>
  )
}
