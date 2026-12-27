import { notFound, permanentRedirect } from 'next/navigation'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import {
  buildSlug,
  checklistMeta,
  listTypesOf,
  parseSlug,
  resolvePlace,
} from '@/lib/checklists'
import { metroOf, townsIn } from '@/lib/metros'
import ChecklistRow from '@/components/checklists/ChecklistRow'
import PageHeader from '@/components/PageHeader'
import SignInNudgeClient from '@/components/checklists/SignInNudgeClient'
import type { Metadata } from 'next'

export const revalidate = 300

/**
 * /checklists/[slug] detail page.
 *
 * Server component shell — fetches restaurant list and per-user tried set.
 * Each row renders a BeenButton (client island) for the check action.
 *
 * Anonymous visitors see the full list with a sign-in nudge in place of
 * the progress ring. The list is still fully rendered for SEO.
 */

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const parsed = parseSlug(slug)
  if (!parsed) return { title: 'Checklist' }

  const meta = checklistMeta(resolvePlace(parsed.citySlug).metro, parsed.type)
  return {
    title: meta.title,
    description: `${meta.subtitle} Track which ones you've tried on Gastronome.`,
  }
}

export default async function ChecklistDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const parsed = parseSlug(slug)
  if (!parsed) notFound()

  const { metro, moved } = resolvePlace(parsed.citySlug)
  if (moved) permanentRedirect(`/checklists/${buildSlug(metro, parsed.type)}`)

  const meta = checklistMeta(metro, parsed.type)
  const supabase = await createServerSupabaseClient()

  const { data: rows } = await supabase
    .from('restaurants')
    .select(
      'id, name, city, state, neighborhood, cuisine, michelin_stars, michelin_designation, eater_38, google_rating, google_review_count, yelp_rating, yelp_review_count, infatuation_rating, social_score, photo_url, google_photo_url'
    )
    .in('city', townsIn(metro))
    .eq('flagged_for_removal', false)
    .or('eater_38.is.true,michelin_stars.gt.0,michelin_designation.eq.bib_gourmand')
    .order('name', { ascending: true })

  // Some town names exist in two states, so the metro is checked per row.
  const restaurantList = (rows ?? []).filter(
    (r) =>
      metroOf({ city: r.city ?? '', state: r.state }) === metro &&
      listTypesOf(r).includes(parsed.type)
  )
  if (restaurantList.length === 0) notFound()

  // --- Auth + tried set ---
  const {
    data: { user },
  } = await supabase.auth.getUser()

  let triedSet = new Set<string>()
  if (user) {
    const restaurantIds = restaurantList.map((r) => r.id)
    const { data: userReviews } = await supabase
      .from('reviews')
      .select('restaurant_id')
      .eq('author_id', user.id)
      .in('restaurant_id', restaurantIds)

    if (userReviews) {
      triedSet = new Set(userReviews.map((r) => r.restaurant_id))
    }
  }

  const triedCount = user ? triedSet.size : 0
  const total = restaurantList.length

  return (
    <>
      <PageHeader
        title={meta.title}
        intro={meta.subtitle}
        crumbs={[{ label: 'Lists', href: '/checklists' }]}
      >
        {user ? (
          <div className="max-w-md">
            <p className="font-bold">
              {triedCount === total
                ? `You've tried all ${total}`
                : `${triedCount} of ${total} tried`}
            </p>
            <div className="mt-2 h-3.5 bg-white" aria-hidden="true">
              <div
                className="h-full"
                style={{ width: `${(triedCount / total) * 100}%`, backgroundColor: 'var(--color-ink)' }}
              />
            </div>
          </div>
        ) : (
          <SignInNudgeClient total={total} />
        )}
      </PageHeader>
      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-8 lg:py-12">
        <div className="grid lg:grid-cols-2 gap-x-12">
          {restaurantList.map((restaurant) => (
            <ChecklistRow
              key={restaurant.id}
              restaurant={restaurant}
              initialTried={triedSet.has(restaurant.id)}
            />
          ))}
        </div>
      </div>
    </>
  )
}
