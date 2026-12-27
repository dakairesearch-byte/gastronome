import Link from 'next/link'
import { getChosenCity } from '@/lib/chosenCity'
import { DEFAULT_CITY } from '@/lib/city'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { topTrendingRestaurants } from '@/lib/ranking/trending'
import SearchAutocomplete from '@/components/search/SearchAutocomplete'
import { EDITORIAL_COLLECTIONS } from '@/lib/collections/editorial'
import { gastronomeScore } from '@/lib/score'
import {
  seededDailyShuffle,
  mmrDiversify,
  imputeQuality,
  buildCohortMedians,
} from '@/lib/ranking/explore'
import Rail from '@/components/home/Rail'
import ForYourTastesRail from '@/components/home/ForYourTastesRail'
import RecentSearches from '@/components/home/RecentSearches'
import FavoritesSection from '@/components/home/FavoritesSection'
import SectionHeader from '@/components/SectionHeader'
import CitySkyline from '@/components/skyline/CitySkyline'
import { cityDishes } from '@/lib/cityDishes'
import { listedIn } from '@/lib/metros'
import type { Restaurant } from '@/types/database'

export const revalidate = 60

/** Canonical collection blurb keyed by its accolade filter value */
function canonicalByAccolade(value: string) {
  return EDITORIAL_COLLECTIONS.find(
    (c) => c.filter.kind === 'accolade' && c.filter.value === value,
  )
}

const michelin = canonicalByAccolade('michelin_star')
const eater = canonicalByAccolade('eater_38')

const EDITORIAL_PICKS = [
  {
    id: 'date-night',
    name: 'Date Night',
    tagline: 'Low-lit French rooms that do the work for you',
    href: '/discover?cuisine=French',
  },
  {
    id: 'quick-lunch',
    name: 'Quick Lunch',
    tagline: 'Great sandwiches, in and out, back to work',
    href: '/discover?cuisine=Sandwiches',
  },
  {
    id: 'michelin-stars',
    name: michelin?.title ?? 'Michelin Stars',
    tagline:
      michelin?.description ?? 'Every starred table in this city, one tap away.',
    href: '/discover?accolade=michelin_star',
  },
  {
    id: 'hidden-gems',
    name: 'Hidden Gems',
    tagline: 'Neighborhood favorites the crowds have not found',
    href: '/discover?accolade=hidden_gems',
  },
  {
    id: 'eater-38',
    name: eater?.title ?? 'Eater 38',
    tagline:
      eater?.description ?? "Eater's essential list of must-try restaurants.",
    href: '/discover?accolade=eater_38',
  },
]

/** /discover falls back to New York when a link carries no city. */
function withCity(href: string, city: string): string {
  return `${href}&city=${encodeURIComponent(city)}`
}

/**
 * Resolve the city to show on the home page.
 *
 * The city picked in the header wins. Otherwise signed-in users get their
 * `profiles.home_city`, and everyone else the NYC default. All paths surface the active city in the section label
 * so the user always knows which city the suggestions are for.
 */
async function resolveHomeCity(
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>,
): Promise<{
  city: string
  userId: string | null
  favoriteCuisines: string[]
}> {
  const { data: { user } } = await supabase.auth.getUser()
  const chosenCity = await getChosenCity()
  if (!user) {
    return { city: chosenCity ?? DEFAULT_CITY, userId: null, favoriteCuisines: [] }
  }
  const { data: profile } = await supabase
    .from('profiles')
    .select('home_city, favorite_cuisines')
    .eq('id', user.id)
    .maybeSingle()
  const homeCity = chosenCity ?? profile?.home_city
  const rawCuisines = profile?.favorite_cuisines
  const favoriteCuisines = Array.isArray(rawCuisines)
    ? rawCuisines.filter((c): c is string => typeof c === 'string')
    : []
  return homeCity
    ? { city: homeCity, userId: user.id, favoriteCuisines }
    : { city: DEFAULT_CITY, userId: user.id, favoriteCuisines }
}

/**
 * Dedupe restaurants top-down: a restaurant that already appears in
 * an earlier rail is removed from later rails.
 */
function dedupeAgainst(candidates: Restaurant[], seen: Set<string>): Restaurant[] {
  const out: Restaurant[] = []
  for (const r of candidates) {
    if (!seen.has(r.id)) {
      out.push(r)
      seen.add(r.id)
    }
  }
  return out
}

/** Today's date string in YYYY-MM-DD format (UTC), stable intra-day. */
function todayDateString(): string {
  return new Date().toISOString().slice(0, 10)
}

/** Number of restaurant columns on this rail. */
const RAIL_SIZE = 6

export default async function HomePage() {
  const supabase = await createServerSupabaseClient()

  const { city, userId, favoriteCuisines } =
    await resolveHomeCity(supabase)

  // ── Rail 1: Trending ──────────────────────────────────────────────────────
  // Existing topTrendingRestaurants — untouched lib. No MMR on this rail.
  const trendingRestaurants = await topTrendingRestaurants(supabase, {
    city,
    window: '7d',
    limit: RAIL_SIZE,
  })

  // ── Fetch the full city pool once — shared across rails 2-4 ──────────────
  // Fetch enough candidates that each rail has room after deduplication.
  const [{ data: cityPool }, skyline] = await Promise.all([
    listedIn(supabase.from('restaurants').select('*'), city)
      // Without an order the 300 are arbitrary and change between visits.
      .order('google_review_count', { ascending: false, nullsFirst: false })
      .limit(300),
    cityDishes(supabase, city, 8),
  ])
  const allCityRestaurants = (cityPool ?? []) as Restaurant[]

  // Pre-compute Gastronome Scores for the whole pool once.
  const scoreMap: Record<string, number> = {}
  for (const r of allCityRestaurants) {
    const gs = gastronomeScore(r)
    if (gs !== null) scoreMap[r.id] = gs.score
  }

  // Dedupe set — tracks what has already been shown in an earlier rail.
  const seen = new Set<string>(trendingRestaurants.map((r) => r.id))

  // ── Rail 2: Best of {city} ────────────────────────────────────────────────
  // gastronomeScore with 2+ sources, sorted by score, then MMR diversify.
  const multiSourceCandidates = allCityRestaurants.filter((r) => {
    const gs = gastronomeScore(r)
    return gs !== null && gs.sourceCount >= 2
  })
  const cityBestSorted = [...multiSourceCandidates].sort(
    (a, b) => (scoreMap[b.id] ?? 0) - (scoreMap[a.id] ?? 0),
  )
  const cityBestPool = dedupeAgainst(cityBestSorted.slice(0, 32), seen)
  const cityBestRaw = mmrDiversify(
    cityBestPool,
    (r) => scoreMap[r.id] ?? 0,
  )
  const cityBestRestaurants = cityBestRaw.slice(0, RAIL_SIZE)
  for (const r of cityBestRestaurants) seen.add(r.id)

  // ── Rail 3: For your tastes ───────────────────────────────────────────────
  // Candidate pool = city restaurants with a score. Server passes the pool
  // and the score map; ForYourTastesRail re-ranks client-side using
  // getTasteAffinity (localStorage). Taste affinities are 1.0 on server.
  //
  // Day-0 fallback (70/20/10 interleave) built server-side:
  //   70% multi-source best
  //   20% favorite_cuisines match
  //   10% explore pool (scoreless with imputation)
  const scoredCandidates = dedupeAgainst(
    [...allCityRestaurants].filter((r) => scoreMap[r.id] !== undefined),
    new Set(seen), // snapshot; don't mutate seen yet
  )

  // Build 70/20/10 fallback for cold-start users.
  // Rounding note: naive rounding starves the 10%
  // explore slot entirely. Guarantee the explore slot at least 1 card and
  // give the cuisine slot the remainder so the day-0 mix stays honest.
  const fallback70Count = Math.round(RAIL_SIZE * 0.7)
  const fallback10Count = Math.max(1, Math.floor(RAIL_SIZE * 0.1))
  const fallback20Count = Math.max(0, RAIL_SIZE - fallback70Count - fallback10Count)

  const bestForFallback = cityBestSorted
    .filter((r) => !seen.has(r.id))
    .slice(0, fallback70Count * 4)
  const fallback70 = mmrDiversify(bestForFallback, (r) => scoreMap[r.id] ?? 0)
    .slice(0, fallback70Count)

  const cuisineMatch = favoriteCuisines.length > 0
    ? allCityRestaurants.filter(
        (r) =>
          r.cuisine &&
          favoriteCuisines.some(
            (c) => c.toLowerCase() === r.cuisine!.toLowerCase(),
          ) &&
          !seen.has(r.id) &&
          !fallback70.find((f) => f.id === r.id),
      )
    : []
  const fallback20 = [...cuisineMatch]
    .sort((a, b) => (scoreMap[b.id] ?? 0) - (scoreMap[a.id] ?? 0))
    .slice(0, fallback20Count)

  // 10% explore picks (scored, deduped, seeded)
  const exploreSeed = `${userId ?? 'anon'}|${todayDateString()}`
  const remainingForExplore = allCityRestaurants.filter(
    (r) =>
      scoreMap[r.id] !== undefined &&
      !seen.has(r.id) &&
      !fallback70.find((f) => f.id === r.id) &&
      !fallback20.find((f) => f.id === r.id),
  )
  const fallback10 = seededDailyShuffle(
    remainingForExplore,
    (r) => scoreMap[r.id] ?? 0,
    exploreSeed,
  ).slice(0, fallback10Count)

  const day0Fallback: Restaurant[] = [...fallback70, ...fallback20, ...fallback10]
  // Backfill: anonymous users have no favorite_cuisines, so the 20% slot can
  // come up empty and leave the rail short. Top up from the remaining
  // city-best pool (already score-sorted, never previously shown).
  if (day0Fallback.length < RAIL_SIZE) {
    const have = new Set(day0Fallback.map((r) => r.id))
    for (const r of cityBestSorted) {
      if (day0Fallback.length >= RAIL_SIZE) break
      if (!seen.has(r.id) && !have.has(r.id)) {
        day0Fallback.push(r)
        have.add(r.id)
      }
    }
  }
  const tasteRailCandidates = dedupeAgainst(scoredCandidates, new Set(seen))

  // Mark these as seen after ForYourTastesRail renders (optimistic).
  // We pass candidates and let the client component pick up to 8 after MMR.
  // Update seen with the top candidates to reduce rail 4 overlap.
  for (const r of tasteRailCandidates.slice(0, RAIL_SIZE)) seen.add(r.id)

  // ── Rail 4: Worth a look ──────────────────────────────────────────────────
  // Scoreless/thin rows ranked by imputeQuality (ordering only, never displayed),
  // then seededDailyShuffle with daily rotation seed.
  //
  // Evidence gate: photo + address required (per plan §3).
  const scorelessCandidates = allCityRestaurants.filter(
    (r) =>
      scoreMap[r.id] === undefined &&
      !seen.has(r.id) &&
      // Evidence gate: must have a photo and an address.
      (r.photo_url || r.photo_urls?.[0] || r.google_photo_url) &&
      r.address,
  )

  // Build cohort medians from scored rows for imputation.
  const scoredRows = allCityRestaurants
    .filter((r) => scoreMap[r.id] !== undefined)
    .map((r) => ({ city: r.city, cuisine: r.cuisine, score: scoreMap[r.id] ?? null }))
  const { cohortMedians, cityMedians } = buildCohortMedians(scoredRows)

  // Rank by imputed quality (ordering only), then seeded daily shuffle.
  const scorelessWithImputed = scorelessCandidates.map((r) => ({
    restaurant: r,
    imputed: imputeQuality(
      { city: r.city, cuisine: r.cuisine },
      cohortMedians,
      cityMedians,
    ) ?? -999,
  }))
  scorelessWithImputed.sort((a, b) => b.imputed - a.imputed)

  // seededDailyShuffle with τ=0.25 on top imputed candidates.
  const worthALookSeed = `${userId ?? 'anon'}|${todayDateString()}`
  const shuffledScoreless = seededDailyShuffle(
    scorelessWithImputed.slice(0, 40).map((x) => x.restaurant),
    (r) => {
      const entry = scorelessWithImputed.find((e) => e.restaurant.id === r.id)
      // Shift imputed up so all values are positive before seededDailyShuffle
      // (it takes log of the score; negative/zero inputs get clamped to 1e-9).
      return Math.max(1e-9, (entry?.imputed ?? 0) + 10)
    },
    worthALookSeed,
  )

  // MMR diversify the explore rail.
  const worthALookRaw = mmrDiversify(
    shuffledScoreless.slice(0, 32),
    // Relevance for MMR: use imputed rank (index as proxy to preserve shuffle order).
    (r) => 1 / (1 + shuffledScoreless.indexOf(r)),
  )
  const worthALookRestaurants = worthALookRaw.slice(0, RAIL_SIZE)

  // ── Editorial picks (count-gated) ────────────────────────────────────────
  const editorialPicks = (
    await Promise.all(
      EDITORIAL_PICKS.map(async (pick) => {
        const url = new URL(pick.href, 'https://placeholder.invalid')
        const cuisine = url.searchParams.get('cuisine')
        const accolade = url.searchParams.get('accolade')

        let q = listedIn(
          supabase.from('restaurants').select('id', { count: 'exact', head: true }),
          city
        )
        if (cuisine) q = q.ilike('cuisine', cuisine)
        if (accolade === 'michelin_star') q = q.gt('michelin_stars', 0)
        if (accolade === 'eater_38') q = q.eq('eater_38', true)
        if (accolade === 'hidden_gems')
          q = q.gte('google_rating', 4.3).lte('google_review_count', 500)
        const { count } = await q

        url.searchParams.set('city', city)
        const href = `/discover${url.search}`

        return { ...pick, href, count: count ?? 0 }
      }),
    )
  ).filter((pick) => pick.count > 0)

  return (
    <>
      <CitySkyline city={city} dishes={skyline}>
        <SearchAutocomplete
          city={city}
          placeholder="Dish or restaurant"
        />
        <p className="mt-3 flex flex-wrap items-center gap-x-4 font-semibold">
          Try
          {['Omakase', 'Birria tacos', 'Fried chicken'].map((dish) => (
            <Link
              key={dish}
              href={withCity(`/discover?q=${encodeURIComponent(dish)}`, city)}
              className="inline-flex items-center min-h-[44px] underline underline-offset-4"
            >
              {dish}
            </Link>
          ))}
        </p>
      </CitySkyline>

      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-14 lg:py-20 grid gap-16 lg:gap-20">
        <Rail
          title={`Trending in ${city}`}
          about="Most new videos and reviews this week."
          surface="trending"
          restaurants={trendingRestaurants}
        />
        <Rail
          title={`Best rated in ${city}`}
          about="High scores that Google and Yelp agree on."
          surface="city-best"
          restaurants={cityBestRestaurants}
        />
        <ForYourTastesRail
          candidates={tasteRailCandidates}
          fallbackRestaurants={day0Fallback}
          city={city}
          scores={scoreMap}
        />
        <Rail
          title="Worth a look"
          about="Not rated yet, so we can't score them. A new set every day."
          surface="worth-a-look"
          restaurants={worthALookRestaurants}
        />

        <RecentSearches city={city} />
        <FavoritesSection />

        {editorialPicks.length > 0 && (
          <section>
            <SectionHeader title={`Ways into ${city}`} />
            <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {editorialPicks.map((pick) => (
                <li key={pick.id}>
                  <Link
                    href={pick.href}
                    className="flex h-full items-start justify-between gap-5 p-5 hover:bg-[var(--color-sky)]"
                    style={{ backgroundColor: 'var(--color-sky-soft)' }}
                  >
                    <span>
                      <span
                        className="display block text-3xl"
                      >
                        {pick.name}
                      </span>
                      <span className="block mt-2">{pick.tagline}</span>
                    </span>
                    <span
                      className="display text-4xl"
                    >
                      {pick.count}
                      <span className="sr-only"> restaurants</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  )
}
