import Link from 'next/link'
import type { ReactNode } from 'react'
import type { CityDish } from '@/lib/cityDishes'
import Bite from './Bite'
import { roofFor, towerFill, towerHeights } from './towers'

/** A leader this far ahead gets a tower of its own, off the top of the page. */
const GIANT_LEAD = 1.8

function leadInWords(times: number): string {
  if (times < 2) return 'nearly twice'
  return `about ${Math.round(times)} times`
}

/**
 * Tallest in the middle and falling away to both sides, so the row reads as a
 * skyline and not as a chart.
 */
function arrange(dishes: CityDish[]): CityDish[] {
  const row: CityDish[] = []
  dishes.forEach((d, i) => (i % 2 ? row.push(d) : row.unshift(d)))
  return row
}

function TowerText({ dish, big = false }: { dish: CityDish; big?: boolean }) {
  return (
    <>
      <span
        className={`display block ${big ? 'text-5xl lg:text-6xl' : 'text-[28px]'}`}
        style={{ color: 'var(--color-sky)' }}
      >
        {dish.mentions.toLocaleString()}
        <span className="sr-only"> mentions, </span>
      </span>
      <span className={`block mt-1.5 font-bold leading-tight line-clamp-3 hyphens-auto break-words ${big ? 'text-lg' : 'text-sm'}`}>
        {dish.name}
      </span>
      <span
        className={`block leading-snug ${big ? '' : 'text-[13px]'}`}
        style={{ color: 'var(--color-on-ink)' }}
      >
        {dish.restaurant.name}
      </span>
    </>
  )
}

/** What a city orders, as its skyline. `children` is the search box. */
export default function CitySkyline({
  city,
  dishes,
  children,
}: {
  city: string
  /** Most mentioned first. */
  dishes: CityDish[]
  children: ReactNode
}) {
  const lead = dishes.length > 1 ? dishes[0].mentions / dishes[1].mentions : 0
  const giant = lead >= GIANT_LEAD ? dishes[0] : null
  const others = giant ? dishes.slice(1) : dishes
  const tallest = others[0]?.mentions ?? 1
  const row = arrange(others.slice(0, 7))
  const heights = towerHeights(row.map((d) => d.mentions), 380, 124)

  return (
    <header className="relative overflow-hidden" style={{ backgroundColor: 'var(--color-sky)' }}>
      <div className="max-w-7xl mx-auto px-6 lg:px-8 lg:min-h-[760px] flex flex-col">
        <div className={`pt-8 lg:pt-12 ${giant ? 'lg:pr-[270px]' : ''}`}>
          <h1 className="text-6xl sm:text-7xl lg:text-[92px] leading-[0.92]">
            What {city} orders
          </h1>
          <p className="mt-3 text-lg max-w-2xl">
            Every tower is a dish. The more people mention it, the taller it stands.
          </p>
          <div className="mt-6 max-w-xl">{children}</div>
        </div>

        {giant && (
          <Link
            href={`/restaurants/${giant.restaurant.id}`}
            className="on-ink block relative mt-8 h-60 text-white lg:absolute lg:mt-0 lg:top-0 lg:bottom-0 lg:h-auto lg:w-[230px] lg:right-[max(2rem,calc((100vw-80rem)/2+2rem))]"
            style={{ background: towerFill(28) }}
          >
            <span className="hidden lg:block">
              <Bite side="left" width={150} top={150} />
            </span>
            <span className="lg:hidden">
              <Bite side="right" width={112} top={28} />
            </span>
            <span className="absolute left-5 right-[120px] lg:right-10 bottom-6">
              <TowerText dish={giant} big />
              <span className="hidden lg:block mt-3 text-sm" style={{ color: 'var(--color-on-ink)' }}>
                That is {leadInWords(lead)} the next one, so this tower keeps going.
              </span>
            </span>
          </Link>
        )}

        {row.length > 0 && (
          <ol
            aria-label={`Most mentioned dishes in ${city}`}
            className={`grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-7 gap-2 items-end mt-auto pt-10 ${
              giant ? 'lg:pr-[254px]' : ''
            }`}
          >
            {row.map((dish, i) => {
              const rank = others.indexOf(dish)
              return (
                <li
                  key={dish.restaurant.id}
                  className={rank > 3 ? 'hidden lg:block' : rank === 3 ? 'hidden sm:block' : ''}
                >
                  <Link href={`/restaurants/${dish.restaurant.id}`} className="on-ink block group">
                    <svg
                      viewBox="0 0 100 40"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                      className="block w-full h-9 -mb-px"
                    >
                      <path d={roofFor(i)} fill="var(--color-ink)" />
                    </svg>
                    <span
                      className="relative block overflow-hidden pl-2.5 pr-3.5 pt-3 text-white group-hover:underline underline-offset-2"
                      style={{ height: heights[i], background: towerFill(9) }}
                    >
                      {!giant && dish.mentions === tallest && (
                        <Bite side="right" width={58} top="46%" />
                      )}
                      <TowerText dish={dish} />
                    </span>
                  </Link>
                </li>
              )
            })}
          </ol>
        )}
      </div>
    </header>
  )
}
