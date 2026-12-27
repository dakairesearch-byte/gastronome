import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import AccoladesBadges from '@/components/AccoladesBadges'
import BookmarkButton from '@/components/BookmarkButton'
import Breadcrumb from '@/components/Breadcrumb'
import FirstFork from '@/components/FirstFork'
import RestaurantCard from '@/components/RestaurantCard'
import ScorePanel from '@/components/ScorePanel'
import ShareButton from '@/components/ShareButton'
import VideoGallery from '@/components/VideoGallery'
import CommunityModule from '@/components/community/CommunityModule'
import PhotoGrid from '@/components/restaurant/PhotoGrid'
import VisitPanel from '@/components/restaurant/VisitPanel'
import RestaurantSkyline from '@/components/skyline/RestaurantSkyline'
import LogItButton from '@/components/verdict/LogItButton'
import { orderLine, rankDishes, type DishCount } from '@/lib/dishes'
import { listedIn, metroOf } from '@/lib/metros'
import { topTrendingRestaurants } from '@/lib/ranking/trending'
import { hasMeaningfulCuisine, isStockFallbackPhoto } from '@/lib/restaurant'
import { GASTRONOME_SCORE_MAX_SOURCES, gastronomeScore } from '@/lib/score'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import type { Restaurant } from '@/types/database'

export const revalidate = 60

/**
 * OG / Twitter metadata for restaurant pages (QA bug #62).
 *
 * Previously restaurant URLs pasted into Slack, iMessage, or Twitter
 * produced a bare link with no title or preview image — embarrassing
 * for an aggregator whose whole pitch is rich restaurant context. We
 * now synthesize a descriptive title and subtitle; the og:image is
 * handled by the file-convention opengraph-image.tsx in this segment
 * (a rendered Score Card), so we do NOT declare openGraph.images here
 * — the file-convention image auto-wires and takes precedence.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>
}): Promise<Metadata> {
  const { id } = await params
  const supabase = await createServerSupabaseClient()
  const { data: restaurant } = await supabase
    .from('restaurants')
    .select(
      'name, cuisine, city, neighborhood, google_rating, description'
    )
    .eq('id', id)
    .single()

  if (!restaurant) {
    // Brand suffix comes from the root layout title template ('%s · Gastronome').
    return { title: 'Restaurant not found' }
  }

  const where = [restaurant.neighborhood, restaurant.city]
    .filter(Boolean)
    .join(', ')
  const cuisine =
    restaurant.cuisine && restaurant.cuisine !== 'Restaurant'
      ? restaurant.cuisine
      : 'Restaurant'
  const ratingBit =
    typeof restaurant.google_rating === 'number'
      ? ` · ${restaurant.google_rating.toFixed(1)}★`
      : ''

  const title = `${restaurant.name} · ${cuisine}${where ? ' in ' + where : ''}${ratingBit}`
  const description =
    restaurant.description ||
    `What people order at ${restaurant.name}${where ? ' in ' + where : ''}, its Google and Yelp ratings on one scale, its awards and its opening hours.`

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'article',
      // og:image is auto-wired from opengraph-image.tsx (Score Card) — no manual declaration needed.
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      // twitter:image is auto-wired from opengraph-image.tsx — no manual declaration needed.
    },
  }
}

const SIMILAR = 3

async function getRestaurantData(id: string) {
  const supabase = await createServerSupabaseClient()
  const { data: restaurant } = await supabase.from('restaurants').select('*').eq('id', id).single()
  if (!restaurant) return null

  const metro = metroOf({ city: restaurant.city ?? '', state: restaurant.state })
  const [sameCuisine, trending, videos, dishRows, community] = await Promise.all([
    hasMeaningfulCuisine(restaurant.cuisine)
      ? listedIn(
          supabase.from('restaurants').select('*').ilike('cuisine', restaurant.cuisine!).neq('id', id),
          metro
        )
          .order('google_review_count', { ascending: false, nullsFirst: false })
          .limit(60)
      : null,
    topTrendingRestaurants(supabase, { city: metro, window: '30d', limit: SIMILAR + 1 }),
    supabase
      .from('restaurant_videos')
      .select('*', { count: 'exact', head: true })
      .eq('restaurant_id', id),
    supabase
      .from('restaurant_top_dishes')
      .select('display_name, total_mentions')
      .eq('restaurant_id', id)
      .order('total_mentions', { ascending: false }),
    supabase
      .from('restaurant_community_stats')
      .select('n_ratings')
      .eq('restaurant_id', id)
      .maybeSingle(),
  ])

  const similar = new Map<string, Restaurant>()
  const byScore = (sameCuisine?.data ?? [])
    .map((r) => ({ r, score: gastronomeScore(r)?.score ?? 0 }))
    .sort((a, b) => b.score - a.score)
    .map(({ r }) => r)
  for (const r of [...byScore, ...trending]) {
    if (r.id !== id && similar.size < SIMILAR) similar.set(r.id, r)
  }

  return {
    restaurant,
    metro,
    similar: [...similar.values()],
    videoCount: videos.count ?? 0,
    dishes: rankDishes(dishRows.data ?? [], 6),
    dinerRatings: community.data?.n_ratings ?? 0,
  }
}

/** Why the first dish is the one to order, in numbers. */
function whyOrder([top, next]: DishCount[]): string {
  const mentions = `${top.mentions.toLocaleString()} mentions`
  if (!next) return `It gets ${mentions}, more than anything else here.`
  const times = top.mentions / next.mentions
  if (times < 1.5) return `It gets ${mentions}, just ahead of the ${next.name}.`
  const rounded = times >= 10 ? Math.round(times) : Number(times.toFixed(1))
  return `It gets ${mentions}, ${rounded} times as many as anything else here.`
}

export default async function RestaurantPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const data = await getRestaurantData(id)
  if (!data) notFound()

  const { restaurant, metro, similar, videoCount, dishes, dinerRatings } = data
  const score = gastronomeScore(restaurant)
  const dishNames = dishes.map((d) => d.name)

  const cuisine = hasMeaningfulCuisine(restaurant.cuisine) ? restaurant.cuisine : null
  const place = [...new Set([restaurant.neighborhood, restaurant.city])].filter(Boolean).join(', ')
  const price =
    restaurant.price_range && restaurant.price_range <= 4 ? '$'.repeat(restaurant.price_range) : null
  const tagline = [cuisine && place ? `${cuisine} in ${place}` : (cuisine ?? place), price]
    .filter(Boolean)
    .join(', ')

  const photos = [
    ...new Set([restaurant.photo_url, restaurant.google_photo_url, ...(restaurant.photo_urls ?? [])]),
  ].filter((url): url is string => !!url && !isStockFallbackPhoto(url))

  const closed =
    restaurant.business_status === 'CLOSED_PERMANENTLY'
      ? 'This restaurant has closed for good.'
      : restaurant.business_status === 'CLOSED_TEMPORARILY'
        ? 'Temporarily closed.'
        : null

  // A tasting-menu place has no dishes to rank; it can explain itself instead.
  const setMenuNote =
    restaurant.menu_format && restaurant.menu_format !== 'a_la_carte'
      ? restaurant.menu_note ||
        `${restaurant.name} serves a set ${restaurant.menu_format.replace(/_/g, ' ')}.`
      : null

  return (
    <>
      <header style={{ backgroundColor: 'var(--color-sky)' }}>
        <div className="max-w-7xl mx-auto px-6 lg:px-8 pt-4">
          <Breadcrumb
            crumbs={[
              { label: 'Discover', href: '/discover' },
              { label: metro, href: `/discover?city=${encodeURIComponent(metro)}` },
              { label: restaurant.name },
            ]}
          />

          {closed && (
            <p
              role="status"
              className="mt-3 px-4 py-3 font-bold text-white"
              style={{ backgroundColor: 'var(--color-ink)' }}
            >
              {closed}
            </p>
          )}

          <div className="grid lg:grid-cols-2 gap-x-12 gap-y-10 items-end pt-8 lg:pt-12">
            <div className="pb-2 lg:pb-12">
              {tagline && <p className="font-semibold">{tagline}</p>}
              <h1 className="mt-1 text-6xl sm:text-7xl lg:text-8xl break-words leading-[0.9]">
                {restaurant.name}
              </h1>

              {dishes.length > 0 ? (
                <>
                  <p
                    className="display mt-5 text-3xl sm:text-4xl"
                  >
                    {orderLine(dishes[0].name)}.
                  </p>
                  <p className="mt-2 text-lg max-w-md">{whyOrder(dishes)}</p>
                </>
              ) : (
                <p className="mt-5 text-lg max-w-md">
                  {setMenuNote ?? 'We have not counted enough dish mentions here to say what to order.'}
                </p>
              )}

              <div className="mt-5">
                <AccoladesBadges restaurant={restaurant} linked />
              </div>

              <div className="mt-6 flex flex-wrap gap-2.5">
                <BookmarkButton restaurantId={restaurant.id} />
                <LogItButton
                  restaurantId={restaurant.id}
                  restaurantName={restaurant.name}
                  restaurantCity={restaurant.city}
                  topDishes={dishNames}
                />
                <ShareButton title={restaurant.name} text={[restaurant.name, tagline].join(': ')} />
              </div>
            </div>

            {dishes.length >= 3 ? (
              <RestaurantSkyline dishes={dishes} />
            ) : (
              photos[0] && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photos[0]} alt={restaurant.name} className="w-full aspect-[4/3] object-cover" />
              )
            )}
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-12 lg:py-16">
        <div className="grid lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] gap-12 lg:gap-16">
          <div className="grid gap-14 content-start">
            {score && <ScorePanel score={score} />}

            {(!score || score.sourceCount <= 1) && dinerRatings === 0 && (
              <FirstFork
                restaurantId={restaurant.id}
                restaurantName={restaurant.name}
                restaurantCity={restaurant.city}
                sourceCount={score?.sourceCount ?? 0}
                maxSources={GASTRONOME_SCORE_MAX_SOURCES}
                topDishes={dishNames}
              />
            )}

            <PhotoGrid name={restaurant.name} photos={dishes.length >= 3 ? photos : photos.slice(1)} />

            <CommunityModule restaurantId={restaurant.id} />

            {videoCount > 0 && (
              <section aria-labelledby="videos-heading">
                <h2 id="videos-heading" className="text-3xl mb-5">
                  {videoCount} {videoCount === 1 ? 'video' : 'videos'} from TikTok and Instagram
                </h2>
                <VideoGallery restaurantId={restaurant.id} />
              </section>
            )}

            {restaurant.description && (
              <section aria-labelledby="about-heading">
                <h2 id="about-heading" className="text-3xl mb-3">
                  About {restaurant.name}
                </h2>
                <p className="text-lg max-w-prose">{restaurant.description}</p>
              </section>
            )}
          </div>

          <aside className="content-start">
            <VisitPanel restaurant={restaurant} />
          </aside>
        </div>

        {similar.length > 0 && (
          <section aria-labelledby="similar-heading" className="mt-16">
            <h2 id="similar-heading" className="text-4xl mb-6">
              Similar in {metro}
            </h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {similar.map((r) => (
                <RestaurantCard key={r.id} restaurant={r} />
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  )
}
