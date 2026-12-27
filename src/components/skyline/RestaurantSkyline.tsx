import type { DishCount } from '@/lib/dishes'
import Bite from './Bite'
import { roofFor, towerFill } from './towers'

/** Towers at least this tall, as a share of the tallest, carry their label inside. */
const LABEL_INSIDE = 0.42

/** A restaurant's own skyline, as the picture on its page. */
export default function RestaurantSkyline({ dishes }: { dishes: DishCount[] }) {
  const tallest = dishes[0].mentions
  return (
    <ol
      aria-label="Most mentioned dishes"
      className="flex items-end gap-2 h-[320px] sm:h-[400px] lg:h-[460px]"
    >
      {dishes.map((dish, i) => {
        const share = Math.max(dish.mentions / tallest, 0.05)
        const inside = share >= LABEL_INSIDE
        const label = (
          <>
            <span
              className={`display block ${i === 0 ? 'text-5xl sm:text-6xl' : 'text-3xl'}`}
              style={{ color: inside ? 'var(--color-sky)' : undefined }}
            >
              {dish.mentions.toLocaleString()}
              <span className="sr-only"> mentions, </span>
            </span>
            <span className={`block mt-1.5 font-bold leading-tight line-clamp-3 hyphens-auto break-words ${i === 0 ? 'text-lg' : 'text-[13px]'}`}>
              {dish.name}
            </span>
          </>
        )
        return (
          <li
            key={dish.name}
            className={`h-full flex flex-col justify-end min-w-0 ${i > 3 ? 'max-sm:hidden' : ''}`}
            style={{ flex: `${i === 0 ? 2 : i === 1 ? 1.35 : 1} 1 0` }}
          >
            {!inside && <div className="pb-2">{label}</div>}
            {inside && (
              <svg
                viewBox="0 0 100 40"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="block w-full h-9 -mb-px flex-shrink-0"
              >
                <path d={roofFor(i)} fill="var(--color-ink)" />
              </svg>
            )}
            <div
              className="relative overflow-hidden flex-shrink-0 text-white"
              style={{ height: `${share * 90}%`, background: towerFill(12) }}
            >
              {i === 0 && <Bite side="right" width={92} top="8%" />}
              {inside && <div className="absolute left-3 sm:left-4 right-5 bottom-4">{label}</div>}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
