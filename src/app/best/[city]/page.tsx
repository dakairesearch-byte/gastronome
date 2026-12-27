import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import Link from 'next/link'
import PageHeader from '@/components/PageHeader'
import { getCityTopDishes, getActiveCities } from '@/lib/dishPages'
import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'

export const revalidate = 3600

/* ------------------------------------------------------------------ */
/*  Static params (active cities only)                                   */
/* ------------------------------------------------------------------ */

export async function generateStaticParams(): Promise<{ city: string }[]> {
  try {
    const cities = await getActiveCities()
    return cities.map((c) => ({ city: c.slug }))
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
  params: Promise<{ city: string }>
}): Promise<Metadata> {
  const { city: citySlug } = await params

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return { title: 'Best dishes' }

  const supabase = createClient<Database>(url, key, { auth: { persistSession: false } })
  const { data: cityData } = await supabase
    .from('cities')
    .select('name')
    .eq('slug', citySlug)
    .eq('is_active', true)
    .single()

  if (!cityData) return { title: 'City not found' }

  const description = `Find the best dishes in ${cityData.name} ranked by Gastronome Score — the best birria tacos, ramen, pizza, and more, based on real reviews and social signals.`

  return {
    title: `Best Dishes in ${cityData.name}`,
    description,
    openGraph: {
      title: `Best Dishes in ${cityData.name} · Gastronome`,
      description,
      type: 'website',
    },
    twitter: {
      card: 'summary',
      title: `Best Dishes in ${cityData.name} · Gastronome`,
      description,
    },
  }
}

/* ------------------------------------------------------------------ */
/*  Page                                                                 */
/* ------------------------------------------------------------------ */

export default async function CityBestPage({
  params,
}: {
  params: Promise<{ city: string }>
}) {
  const { city: citySlug } = await params

  // Resolve city name for display
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) notFound()

  const supabase = createClient<Database>(url, key, { auth: { persistSession: false } })
  const { data: cityData } = await supabase
    .from('cities')
    .select('name, slug')
    .eq('slug', citySlug)
    .eq('is_active', true)
    .single()

  if (!cityData) notFound()

  const dishes = await getCityTopDishes(citySlug)

  if (dishes.length === 0) notFound()

  const { name } = cityData
  return (
    <>
      <PageHeader
        title={`Best dishes in ${name}`}
        intro="Pick a dish to see who makes it best. The number is how many places are known for it."
        crumbs={[{ label: 'Discover', href: `/discover?city=${encodeURIComponent(name)}` }]}
      />
      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-10 lg:py-14">
        <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {dishes.map((dish) => (
            <li key={dish.dishSlug}>
              <Link
                href={`/best/${citySlug}/${dish.dishSlug}`}
                className="flex h-full items-center justify-between gap-4 px-5 py-4 hover:bg-[var(--color-sky)]"
                style={{ backgroundColor: 'var(--color-sky-soft)' }}
              >
                <span className="display text-3xl">{dish.dishDisplayName}</span>
                <span className="display text-3xl">
                  {dish.restaurantCount}
                  <span className="sr-only"> restaurants</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}
