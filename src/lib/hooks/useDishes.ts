'use client'

import { useEffect, useState } from 'react'
import { rankDishes, type DishCount, type DishRow } from '@/lib/dishes'
import { createClient } from '@/lib/supabase/client'

/**
 * Dishes for the skyline on a card. A page can hold dozens of cards, so ids
 * asked for in the same moment go out as one query, and each answer is kept.
 */
const known = new Map<string, DishCount[]>()
const waiting = new Map<string, ((dishes: DishCount[]) => void)[]>()
/** 8 rows a restaurant at most, so this stays under the 1,000-row cap. */
const BATCH = 100

async function load(ids: string[]) {
  const { data } = await createClient()
    .from('restaurant_top_dishes')
    .select('restaurant_id, display_name, total_mentions')
    .in('restaurant_id', ids)
    .gte('total_mentions', 2)
  const rows = new Map<string, DishRow[]>()
  for (const row of data ?? []) {
    rows.set(row.restaurant_id, [...(rows.get(row.restaurant_id) ?? []), row])
  }
  for (const id of ids) {
    const dishes = rankDishes(rows.get(id) ?? [], 4)
    if (data) known.set(id, dishes) // a failed load may be retried later
    waiting.get(id)?.forEach((answer) => answer(dishes))
    waiting.delete(id)
  }
}

function request(id: string, answer: (dishes: DishCount[]) => void) {
  if (waiting.size === 0) {
    setTimeout(() => {
      const ids = [...waiting.keys()]
      for (let i = 0; i < ids.length; i += BATCH) void load(ids.slice(i, i + BATCH))
    }, 0)
  }
  waiting.set(id, [...(waiting.get(id) ?? []), answer])
}

/** Up to four dishes, most mentioned first. Null while loading. */
export function useDishes(restaurantId: string): DishCount[] | null {
  const [answer, setAnswer] = useState<{ id: string; dishes: DishCount[] } | null>(null)
  useEffect(() => {
    if (known.has(restaurantId)) return
    let active = true
    request(restaurantId, (dishes) => {
      if (active) setAnswer({ id: restaurantId, dishes })
    })
    return () => {
      active = false
    }
  }, [restaurantId])
  return known.get(restaurantId) ?? (answer?.id === restaurantId ? answer.dishes : null)
}
