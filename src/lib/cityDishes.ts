import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import { isDish, shortDishName } from './dishes'
import { listedIn } from './metros'

export interface CityDish {
  name: string
  mentions: number
  restaurant: { id: string; name: string }
}

/**
 * The most mentioned dish of each of a city's most talked-about restaurants,
 * for the skyline on the home page.
 */
export async function cityDishes(
  supabase: SupabaseClient<Database>,
  city: string,
  limit: number
): Promise<CityDish[]> {
  const { data } = await listedIn(
    supabase
      .from('restaurant_top_dishes')
      .select('display_name, total_mentions, restaurant:restaurants!inner(id, name)'),
    city,
    'restaurant'
  )
    .order('total_mentions', { ascending: false, nullsFirst: false })
    .limit(limit * 8)

  const best = new Map<string, CityDish>()
  for (const row of data ?? []) {
    if (best.size === limit) break
    if (best.has(row.restaurant.id) || !isDish(row.display_name)) continue
    best.set(row.restaurant.id, {
      name: shortDishName(row.display_name),
      mentions: row.total_mentions ?? 0,
      restaurant: row.restaurant,
    })
  }
  return [...best.values()]
}
