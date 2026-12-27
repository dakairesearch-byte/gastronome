import SectionHeader from '@/components/SectionHeader'
import type { Restaurant } from '@/types/database'
import RailCard from './RailCard'
import RailImpressionTracker from './RailImpressionTracker'

/** A row of restaurants on the home page, with a line on how they were picked. */
export default function Rail({
  title,
  about,
  surface,
  restaurants,
}: {
  title: string
  about: string
  /** The rail's key in the impression log. */
  surface: string
  restaurants: Restaurant[]
}) {
  if (restaurants.length === 0) return null
  return (
    <section>
      <SectionHeader title={title} about={about} />
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {restaurants.map((r, i) => (
          <RailCard key={r.id} restaurant={r} surface={surface} position={i} />
        ))}
      </div>
      <RailImpressionTracker surface={surface} restaurantIds={restaurants.map((r) => r.id)} />
    </section>
  )
}
