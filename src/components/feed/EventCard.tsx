import Link from 'next/link'
import { formatDistanceToNow, parseISO } from 'date-fns'
import type { FeedEvent } from '@/lib/events'

/** What was added, as a line under the restaurant's name. */
function describeEvent(event: FeedEvent): string {
  switch (event.kind) {
    case 'restaurant_added':
      return 'New on Gastronome'
    case 'videos_added': {
      const count = event.count ?? 1
      const where = event.platform === 'instagram' ? 'Instagram' : 'TikTok'
      return `${count} new ${count === 1 ? 'video' : 'videos'} from ${where}`
    }
    case 'review_added':
      return 'New review'
    case 'photos_added':
      return 'New photo'
  }
}

/** One line of the What's new page. */
export default function EventCard({ event }: { event: FeedEvent }) {
  return (
    <article
      className="relative flex flex-wrap items-baseline justify-between gap-x-4 py-4 border-t hover:bg-[var(--color-sky-soft)]"
      style={{ borderColor: 'var(--color-border)' }}
    >
      <div>
        <h3 className="text-[26px] leading-none">
          <Link href={`/restaurants/${event.restaurant_id}`} className="after:absolute after:inset-0">
            {event.restaurant_name}
          </Link>
        </h3>
        <p className="mt-1">
          {[describeEvent(event), event.restaurant_city].filter(Boolean).join(', ')}
        </p>
      </div>
      <time dateTime={event.timestamp} style={{ color: 'var(--color-text-secondary)' }}>
        {formatDistanceToNow(parseISO(event.timestamp), { addSuffix: true })}
      </time>
    </article>
  )
}
