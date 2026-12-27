import { Clock } from 'lucide-react'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import {
  fetchRecentEvents,
  groupEventsByDay,
  type FeedEvent,
} from '@/lib/events'
import FeedFilterChips, {
  type FeedFilter,
} from '@/components/feed/FeedFilterChips'
import EventCard from '@/components/feed/EventCard'
import EmptyState from '@/components/EmptyState'
import PageHeader from '@/components/PageHeader'

export const revalidate = 60

export const metadata = {
  // Brand suffix comes from the root layout title template ('%s · Gastronome').
  title: "What's new",
  description:
    'Reverse-chronological feed of new restaurants, videos, reviews, and photos across Gastronome.',
}

interface SearchParamsInput {
  filter?: string
}

function parseFilter(value: string | undefined): FeedFilter {
  if (
    value === 'restaurants' ||
    value === 'videos' ||
    value === 'reviews' ||
    value === 'photos'
  )
    return value
  return 'all'
}

function applyFilter(events: FeedEvent[], filter: FeedFilter): FeedEvent[] {
  switch (filter) {
    case 'all':
      return events
    case 'restaurants':
      return events.filter((e) => e.kind === 'restaurant_added')
    case 'videos':
      return events.filter((e) => e.kind === 'videos_added')
    case 'reviews':
      return events.filter((e) => e.kind === 'review_added')
    case 'photos':
      return events.filter((e) => e.kind === 'photos_added')
  }
}

export default async function RecentPage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsInput>
}) {
  const raw = await searchParams
  const filter = parseFilter(raw.filter)

  const supabase = await createServerSupabaseClient()
  const allEvents = await fetchRecentEvents(supabase, { lookbackDays: 30 })
  const events = applyFilter(allEvents, filter)
  const groups = groupEventsByDay(events)

  const sections: { title: string; events: FeedEvent[] }[] = [
    { title: 'Today', events: groups.today },
    { title: 'Yesterday', events: groups.yesterday },
    { title: 'This week', events: groups.thisWeek },
    { title: 'Earlier', events: groups.earlier },
  ].filter((s) => s.events.length > 0)

  return (
    <>
      <PageHeader title="What's new" intro="Restaurants, videos, reviews and photos added in the last 30 days.">
        <FeedFilterChips active={filter} />
      </PageHeader>
      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-10 lg:py-14">
        {sections.length === 0 ? (
          <EmptyState
            icon={Clock}
            title="Nothing yet"
            description={
              filter === 'all'
                ? 'Nothing new in the last 30 days. Check back later.'
                : 'No matching events in the last 30 days.'
            }
          />
        ) : (
          <div className="space-y-10">
            {sections.map(({ title, events: sectionEvents }) => (
              <section key={title}>
                <h2 className="text-3xl mb-2">{title}</h2>
                <div>
                  {sectionEvents.map((e) => (
                    <EventCard key={e.id} event={e} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </>
  )
}
