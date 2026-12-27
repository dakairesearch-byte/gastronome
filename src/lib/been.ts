import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * "Been there" is a review row without an opinion: submit_verdict called with
 * only the restaurant. Both functions return a message to show, or null when
 * it worked.
 */

export async function markBeen(
  supabase: SupabaseClient,
  restaurantId: string
): Promise<string | null> {
  const { error } = await supabase.rpc('submit_verdict', { p_restaurant_id: restaurantId })
  if (!error) return null
  console.error('[been] submit_verdict failed:', error)
  // P0001 is the function's own daily limit on places with few reviews.
  return error.code === 'P0001'
    ? "That's the limit of 3 new places a day. Try again tomorrow."
    : 'Could not save that. Try again.'
}

/** Only removes a bare "been there": a rating is never deleted by an untick. */
export async function unmarkBeen(
  supabase: SupabaseClient,
  userId: string,
  restaurantId: string
): Promise<string | null> {
  const { data, error } = await supabase
    .from('reviews')
    .delete()
    .eq('author_id', userId)
    .eq('restaurant_id', restaurantId)
    .is('rating', null)
    .is('would_return', null)
    .is('dish_tags', null)
    .select('id')
  if (error) {
    console.error('[been] undo failed:', error)
    return 'Could not undo that. Try again.'
  }
  return data.length ? null : "You've rated this place, so it stays ticked."
}
