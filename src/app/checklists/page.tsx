import { createServerSupabaseClient } from '@/lib/supabase/server'
import { buildSlug, checklistMeta, groupChecklists, listTypesOf } from '@/lib/checklists'
import { metroOf } from '@/lib/metros'
import PageHeader from '@/components/PageHeader'
import { getChosenCity } from '@/lib/chosenCity'
import ChecklistCard from '@/components/checklists/ChecklistCard'
import type { Metadata } from 'next'

export const revalidate = 300

export const metadata: Metadata = {
  title: 'Lists',
  description: 'Track the restaurants on the essential city lists — Eater 38, Michelin stars, and Bib Gourmand — and see how many you\'ve tried.',
}

/**
 * /checklists index: the award lists of each metro area, biggest metro first,
 * with the visitor's progress when signed in.
 */

const AWARD_COLUMNS = 'city, state, eater_38, michelin_stars, michelin_designation'

export default async function ChecklistsPage() {
  const supabase = await createServerSupabaseClient()

  // Session may be null for anonymous visitors.
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const [{ data: restaurants }, reviews] = await Promise.all([
    supabase
      .from('restaurants')
      .select(AWARD_COLUMNS)
      .eq('flagged_for_removal', false)
      .or('eater_38.is.true,michelin_stars.gt.0,michelin_designation.eq.bib_gourmand'),
    user
      ? supabase
          .from('reviews')
          .select(`restaurants!inner(${AWARD_COLUMNS})`)
          .eq('author_id', user.id)
          .eq('restaurants.flagged_for_removal', false)
      : null,
  ])

  // The visitor's own city first, then the biggest.
  const chosen = await getChosenCity()
  const metros = groupChecklists(restaurants ?? []).sort(
    (a, b) => Number(b.metro === chosen) - Number(a.metro === chosen)
  )

  // Tried places per list, keyed by the list's slug.
  const tried = new Map<string, number>()
  for (const { restaurants: r } of reviews?.data ?? []) {
    if (!r?.city) continue
    const metro = metroOf({ city: r.city, state: r.state })
    for (const type of listTypesOf(r)) {
      const slug = buildSlug(metro, type)
      tried.set(slug, (tried.get(slug) ?? 0) + 1)
    }
  }

  return (
    <>
      <PageHeader
        title="Lists"
        intro={
          user
            ? 'The award lists of each city. Tick places off as you go.'
            : 'The award lists of each city. Sign in to tick places off as you go.'
        }
      />
      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-10 lg:py-14 grid gap-12">
        {metros.map(({ metro, lists }) => (
          <section key={metro}>
            <h2 className="text-4xl mb-4">{metro}</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {lists.map(({ type, total }) => {
                const meta = checklistMeta(metro, type)
                return (
                  <ChecklistCard
                    key={meta.slug}
                    meta={meta}
                    total={total}
                    tried={user ? (tried.get(meta.slug) ?? 0) : null}
                  />
                )
              })}
            </div>
          </section>
        ))}
      </div>
    </>
  )
}
