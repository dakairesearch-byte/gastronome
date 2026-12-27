import { createServerSupabaseClient } from '@/lib/supabase/server'
import { buildSlug, checklistMeta, groupChecklists, listTypesOf } from '@/lib/checklists'
import { metroOf } from '@/lib/metros'
import ChecklistCard from '@/components/checklists/ChecklistCard'
import type { Metadata } from 'next'

export const revalidate = 300

export const metadata: Metadata = {
  title: 'Checklists',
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

  const metros = groupChecklists(restaurants ?? [])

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
    // div, not <main> — the root layout already wraps every page in
    // <main id="main-content">; nested main landmarks are invalid HTML.
    <div
      className="max-w-3xl mx-auto px-4 sm:px-6 py-8 md:py-12 pb-28 md:pb-12"
      style={{ minHeight: '60vh' }}
    >
      {/* Page header */}
      <div className="mb-8">
        <h1
          className="text-2xl md:text-3xl font-bold leading-tight"
          style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}
        >
          Checklists
        </h1>
        <p
          className="mt-2 text-base"
          style={{ fontFamily: 'var(--font-body)', color: 'var(--color-text-secondary)' }}
        >
          Track the essential city lists — Eater 38, Michelin stars, and Bib Gourmand.
        </p>
        {!user && (
          <p
            className="mt-2 text-sm"
            style={{ fontFamily: 'var(--font-body)', color: 'var(--color-text-secondary)' }}
          >
            Sign in to track your progress.
          </p>
        )}
      </div>

      {metros.length === 0 ? (
        <div
          className="text-center py-16"
          style={{ color: 'var(--color-text-secondary)', fontFamily: 'var(--font-body)' }}
        >
          No checklists available yet.
        </div>
      ) : (
        <div className="space-y-10">
          {metros.map(({ metro, lists }) => (
            <section key={metro}>
              <h2
                className="mb-3 text-xs uppercase tracking-widest"
                style={{
                  fontFamily: 'var(--font-body)',
                  letterSpacing: '0.12em',
                  color: 'var(--color-text-secondary)',
                }}
              >
                {metro}
              </h2>
              <div className="space-y-3">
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
      )}
    </div>
  )
}
