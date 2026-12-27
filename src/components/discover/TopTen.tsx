'use client'

import RestaurantRow from '@/components/RestaurantRow'
import SectionHeader from '@/components/SectionHeader'
import { orderLine } from '@/lib/dishes'
import { useDishes } from '@/lib/hooks/useDishes'
import { describeRestaurant } from '@/lib/restaurant'
import { gastronomeScore } from '@/lib/score'
import type { Restaurant } from '@/types/database'

function Row({ restaurant, rank }: { restaurant: Restaurant; rank: number }) {
  const top = useDishes(restaurant.id)?.[0]
  return (
    <RestaurantRow
      restaurantId={restaurant.id}
      title={restaurant.name}
      rank={rank}
      score={gastronomeScore(restaurant)?.score}
    >
      <p style={{ color: 'var(--color-text-secondary)' }}>{describeRestaurant(restaurant)}</p>
      {top && <p className="font-semibold">{orderLine(top.name)}</p>}
    </RestaurantRow>
  )
}

/** The ten best-scored restaurants of a city, in order. */
export default function TopTen({ city, restaurants }: { city: string; restaurants: Restaurant[] }) {
  return (
    <section>
      <SectionHeader title={`Top ten in ${city}`} about="The highest Gastronome Scores." />
      <ol className="grid lg:grid-cols-2 lg:grid-flow-col lg:grid-rows-5 gap-x-12">
        {restaurants.slice(0, 10).map((r, i) => (
          <li key={r.id}>
            <Row restaurant={r} rank={i + 1} />
          </li>
        ))}
      </ol>
    </section>
  )
}
