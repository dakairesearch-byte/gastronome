'use client'

import Link from 'next/link'
import { useMemo } from 'react'
import EmptyState from '@/components/EmptyState'
import SectionHeader from '@/components/SectionHeader'
import TopTen from '@/components/discover/TopTen'
import { EDITORIAL_COLLECTIONS } from '@/lib/collections/editorial'
import { DEFAULT_FILTERS } from '@/lib/discoverFilters'
import useDiscoverResults from '@/lib/hooks/useDiscoverResults'
import { MapPin } from 'lucide-react'

/** Discover before a search: the city's top ten and the ready-made lists. */
export default function DiscoverBrowse({ city }: { city: string }) {
  const filters = useMemo(() => ({ ...DEFAULT_FILTERS, cities: city ? [city] : [] }), [city])
  const { restaurants, loading } = useDiscoverResults({ filters, sort: 'gastronome', query: '' })

  return (
    <div className="grid gap-16">
      {restaurants.length > 0 ? (
        <TopTen city={city} restaurants={restaurants} />
      ) : loading ? (
        <div className="grid gap-4" aria-hidden="true">
          <div className="animate-shimmer h-10 w-72" />
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="animate-shimmer h-[104px]" />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={MapPin}
          title={`Nothing in ${city} yet`}
          description="Pick another city at the top of the page."
        />
      )}

      <section>
        <SectionHeader title="Lists" about="From the guides, and a few of our own." />
        <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {EDITORIAL_COLLECTIONS.map((c) => (
            <li key={c.slug}>
              <Link
                href={`/discover?preset=${c.slug}&city=${encodeURIComponent(city)}`}
                className="block h-full p-5 hover:bg-[var(--color-sky)]"
                style={{ backgroundColor: 'var(--color-sky-soft)' }}
              >
                <h3 className="text-3xl">{c.title}</h3>
                <p className="mt-2">{c.description}</p>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
