import type { DishCount } from '@/lib/dishes'
import Bite from './Bite'
import { towerFill, towerHeights } from './towers'

/**
 * A restaurant's dishes as a small skyline: one tower each, taller for more
 * mentions, with a bite out of the most mentioned. Used on cards.
 */
export default function DishSkyline({
  dishes,
  height = 128,
}: {
  dishes: DishCount[]
  /** Height of the tallest tower in px. */
  height?: number
}) {
  const heights = towerHeights(dishes.map((d) => d.mentions), height, 5)
  return (
    <ol
      aria-label="Most mentioned dishes"
      className="grid grid-cols-4 items-end gap-1.5 px-3.5 pt-3.5"
      style={{ backgroundColor: 'var(--color-sky)' }}
    >
      {dishes.map((dish, i) => (
        <li key={dish.name} className="flex flex-col gap-1.5">
          <span className="text-[13px] leading-tight font-semibold line-clamp-3 hyphens-auto break-words">
            {dish.name}
            <span className="sr-only">, {dish.mentions.toLocaleString()} mentions</span>
          </span>
          <span
            className="relative block overflow-hidden"
            style={{ height: heights[i], background: towerFill(8) }}
          >
            {i === 0 && <Bite side="right" width={34} top={10} />}
          </span>
        </li>
      ))}
    </ol>
  )
}
