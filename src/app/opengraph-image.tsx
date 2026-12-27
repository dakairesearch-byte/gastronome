import { cityDishes } from '@/lib/cityDishes'
import { DEFAULT_CITY } from '@/lib/city'
import { OG_SIZE, shareCard } from '@/lib/og/card'
import { createServerSupabaseClient } from '@/lib/supabase/server'

export const alt = 'Gastronome: what every restaurant is known for'
export const size = OG_SIZE
export const contentType = 'image/png'

/** Shared links to any page without a picture of its own. */
export default async function Image() {
  const supabase = await createServerSupabaseClient()
  // The leader is so far ahead in New York that the rest would vanish beside it.
  const dishes = (await cityDishes(supabase, DEFAULT_CITY, 5)).slice(1)
  return shareCard({
    title: 'What every restaurant is known for',
    line: 'The dishes people name, and one honest score.',
    dishes,
  })
}
