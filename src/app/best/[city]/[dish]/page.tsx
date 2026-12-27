import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { getDishPageData, getActiveCities, getCityTopDishes } from '@/lib/dishPages'
import MentionBar from '@/components/MentionBar'
import PageHeader from '@/components/PageHeader'
import RestaurantRow from '@/components/RestaurantRow'
import BookmarkButton from '@/components/BookmarkButton'
import AccoladesBadges from '@/components/AccoladesBadges'
import { describeRestaurant } from '@/lib/restaurant'

export const revalidate = 3600

/* ------------------------------------------------------------------ */
/*  Static params (active cities × qualifying dishes)                   */
/* ------------------------------------------------------------------ */

export async function generateStaticParams(): Promise<
  { city: string; dish: string }[]
> {
  try {
    const cities = await getActiveCities()
    const params: { city: string; dish: string }[] = []
    for (const city of cities) {
      const dishes = await getCityTopDishes(city.slug)
      for (const d of dishes) {
        params.push({ city: city.slug, dish: d.dishSlug })
      }
    }
    return params
  } catch {
    return []
  }
}

/* ------------------------------------------------------------------ */
/*  Metadata                                                             */
/* ------------------------------------------------------------------ */

export async function generateMetadata({
  params,
}: {
  params: Promise<{ city: string; dish: string }>
}): Promise<Metadata> {
  const { city: citySlug, dish: dishSlug } = await params
  const data = await getDishPageData(citySlug, dishSlug)

  if (!data) {
    return { title: 'Not found' }
  }

  const { dishDisplayName, city, restaurants } = data
  const topRestaurant = restaurants[0]?.restaurant.name ?? ''
  const description = `Ranked by Gastronome Score: the best ${dishDisplayName} in ${city.name}. ${topRestaurant ? `Top pick: ${topRestaurant}.` : ''} Based on reviews, Google ratings, TikTok, and Instagram across ${restaurants.length} restaurants.`

  return {
    title: `Best ${dishDisplayName} in ${city.name}`,
    description,
    openGraph: {
      title: `Best ${dishDisplayName} in ${city.name} · Gastronome`,
      description,
      type: 'website',
    },
    twitter: {
      card: 'summary',
      title: `Best ${dishDisplayName} in ${city.name} · Gastronome`,
      description,
    },
  }
}

/* ------------------------------------------------------------------ */
/*  Page                                                                 */
/* ------------------------------------------------------------------ */

export default async function DishPage({
  params,
}: {
  params: Promise<{ city: string; dish: string }>
}) {
  const { city: citySlug, dish: dishSlug } = await params
  const data = await getDishPageData(citySlug, dishSlug)

  if (!data) notFound()

  const { dishDisplayName, city, restaurants } = data

  const mostMentions = Math.max(...restaurants.map((r) => r.dish.total_mentions), 1)

  return (
    <>
      <PageHeader
        title={`Best ${dishDisplayName} in ${city.name}`}
        intro={`${restaurants.length} places known for it, highest Gastronome Score first.`}
        crumbs={[{ label: `Best dishes in ${city.name}`, href: `/best/${city.slug}` }]}
      />
      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-10 lg:py-14">
        <ol className="max-w-3xl">
          {restaurants.map(({ restaurant, dish, gastronomeScore }, i) => (
            <li key={restaurant.id}>
              <RestaurantRow
                restaurantId={restaurant.id}
                headingLevel="h2"
                title={restaurant.name}
                rank={i + 1}
                score={gastronomeScore}
                action={<BookmarkButton restaurantId={restaurant.id} variant="card" />}
              >
                <p style={{ color: 'var(--color-text-secondary)' }}>
                  {describeRestaurant(restaurant)}
                </p>
                <MentionBar mentions={dish.total_mentions} most={mostMentions} />
                <div className="mt-2">
                  <AccoladesBadges restaurant={restaurant} />
                </div>
              </RestaurantRow>
            </li>
          ))}
        </ol>
        <p className="mt-8 max-w-prose text-sm" style={{ color: 'var(--color-text-secondary)' }}>
          The score rates the whole restaurant. The bar shows how often people mention its{' '}
          {dishDisplayName.toLowerCase()}. Awards never change the score.
        </p>
      </div>
    </>
  )
}
