import { rankDishes } from '@/lib/dishes'
import { OG_SIZE, shareCard } from '@/lib/og/card'
import { describeRestaurant } from '@/lib/restaurant'
import { gastronomeScore } from '@/lib/score'
import { createServerSupabaseClient } from '@/lib/supabase/server'

export const alt = "The restaurant's score and most mentioned dishes"
export const size = OG_SIZE
export const contentType = 'image/png'

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createServerSupabaseClient()
  const [{ data: restaurant }, { data: rows }] = await Promise.all([
    supabase.from('restaurants').select('*').eq('id', id).single(),
    supabase
      .from('restaurant_top_dishes')
      .select('display_name, total_mentions')
      .eq('restaurant_id', id),
  ])
  if (!restaurant) {
    return shareCard({ title: 'Gastronome', line: 'What every restaurant is known for.', dishes: [] })
  }
  return shareCard({
    title: restaurant.name,
    line: describeRestaurant(restaurant),
    score: gastronomeScore(restaurant)?.score,
    dishes: rankDishes(rows ?? [], 4),
  })
}
