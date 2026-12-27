import Link from 'next/link'
import type { ReactNode } from 'react'

/** One line of a ranked list of restaurants or dishes. All of it opens the restaurant. */
export default function RestaurantRow({
  restaurantId,
  title,
  rank,
  score,
  action,
  headingLevel: Heading = 'h3',
  children,
}: {
  restaurantId: string
  title: string
  rank?: number
  score?: number | null
  /** A button at the end, which works on its own. Left out on phones. */
  action?: ReactNode
  /** One below the heading the list stands under. */
  headingLevel?: 'h2' | 'h3'
  children: ReactNode
}) {
  return (
    <div
      className="relative flex items-center gap-3 sm:gap-4 py-4 min-h-[104px] border-t hover:bg-[var(--color-sky-soft)]"
      style={{ borderColor: 'var(--color-border)' }}
    >
      {rank != null && (
        <span className="display text-4xl w-10 flex-shrink-0" style={{ color: 'var(--color-crust)' }}>
          {rank}
        </span>
      )}
      <div className="flex-1 min-w-0">
        <Heading className="text-[26px] leading-none">
          <Link href={`/restaurants/${restaurantId}`} className="after:absolute after:inset-0">
            {title}
          </Link>
        </Heading>
        <div className="mt-1">{children}</div>
      </div>
      {score != null && (
        <span className="display text-[44px] flex-shrink-0">
          <span className="sr-only">Gastronome Score </span>
          {score.toFixed(1)}
        </span>
      )}
      {action && <div className="relative flex-shrink-0 max-sm:hidden">{action}</div>}
    </div>
  )
}
