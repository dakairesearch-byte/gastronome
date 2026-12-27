'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import BeenButton from './BeenButton'
import { describeRestaurant } from '@/lib/restaurant'
import { gastronomeScore } from '@/lib/score'
import type { ChecklistRestaurant } from '@/lib/checklists'

interface ChecklistRowProps {
  restaurant: ChecklistRestaurant
  initialTried: boolean
}

export default function ChecklistRow({
  restaurant,
  initialTried,
}: ChecklistRowProps) {
  const [tried, setTried] = useState(initialTried)
  const router = useRouter()
  const score = gastronomeScore(restaurant)?.score

  return (
    <div
      className="flex items-center gap-4 py-4 border-t"
      style={{ borderColor: 'var(--color-border)' }}
    >
      <BeenButton
        restaurantId={restaurant.id}
        initialTried={tried}
        onToggle={(next) => {
          setTried(next)
          router.refresh() // the page header counts the ticks
        }}
      />
      <Link href={`/restaurants/${restaurant.id}`} className="flex-1 min-w-0 group">
        <h2 className={`text-[26px] leading-none ${tried ? 'line-through' : 'group-hover:underline'}`}>
          {restaurant.name}
        </h2>
        <p className="mt-1" style={{ color: 'var(--color-text-secondary)' }}>
          {describeRestaurant(restaurant)}
        </p>
      </Link>
      {score != null && (
        <span className="display text-4xl">
          <span className="sr-only">Gastronome Score </span>
          {score.toFixed(1)}
        </span>
      )}
    </div>
  )
}
