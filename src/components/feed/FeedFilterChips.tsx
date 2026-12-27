'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useTransition } from 'react'

export type FeedFilter = 'all' | 'restaurants' | 'videos' | 'reviews' | 'photos'

const CHIPS: { key: FeedFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'restaurants', label: 'Restaurants' },
  { key: 'videos', label: 'Videos' },
  { key: 'reviews', label: 'Reviews' },
  { key: 'photos', label: 'Photos' },
]

interface FeedFilterChipsProps {
  active: FeedFilter
}

/**
 * Filter chips at the top of /recent. Controls which event kinds
 * are shown. URL-driven via `?filter=...` so links are shareable.
 */
export default function FeedFilterChips({ active }: FeedFilterChipsProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [, startTransition] = useTransition()

  const onClick = useCallback(
    (key: FeedFilter) => {
      const params = new URLSearchParams(searchParams.toString())
      if (key === 'all') params.delete('filter')
      else params.set('filter', key)
      const qs = params.toString()
      startTransition(() => {
        router.push(qs ? `/recent?${qs}` : '/recent')
      })
    },
    [router, searchParams]
  )

  return (
    <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide">
      {CHIPS.map(({ key, label }) => (
        <button
          key={key}
          type="button"
          onClick={() => onClick(key)}
          aria-pressed={active === key}
          className={`px-4 min-h-[44px] font-semibold whitespace-nowrap border-2 border-[var(--color-ink)] ${
            active === key ? 'bg-[var(--color-ink)] text-white' : ''
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
