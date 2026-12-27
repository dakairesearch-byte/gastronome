import { Globe, MapPin, Phone } from 'lucide-react'
import StaticMapTile from '@/components/StaticMapTile'
import { weekHours } from '@/lib/hours'
import type { Restaurant } from '@/types/database'

const ROW = 'flex items-center gap-3 min-h-[48px] font-semibold hover:underline underline-offset-4'

/** Directions in Google Maps, which opens the app on a phone. */
function directionsUrl(r: Restaurant): string {
  const params = new URLSearchParams({
    api: '1',
    destination:
      r.latitude != null && r.longitude != null
        ? `${r.latitude},${r.longitude}`
        : [r.name, r.address ?? r.city].filter(Boolean).join(', '),
  })
  if (r.google_place_id) params.set('destination_place_id', r.google_place_id)
  return `https://www.google.com/maps/dir/?${params}`
}

/** Where it is, when it is open, and how to reach it. */
export default function VisitPanel({ restaurant: r }: { restaurant: Restaurant }) {
  const week = weekHours(r.hours, r.state)
  const today = week?.find((d) => d.isToday)
  const checked = r.last_fetched_at
    ? new Date(r.last_fetched_at).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    : null
  const isClosed = r.business_status?.startsWith('CLOSED')

  return (
    <section aria-labelledby="visit-heading">
      <h2 id="visit-heading" className="text-3xl">
        Go
      </h2>

      {!isClosed && (
        <div className="mt-4">
          {today && (
            <p className="text-lg font-bold">
              Today: {today.hours === 'Closed' ? 'closed' : today.hours}
            </p>
          )}
          {week ? (
            <>
              <details className="mt-1">
                <summary className="min-h-[44px] flex items-center cursor-pointer font-semibold underline underline-offset-4">
                  All week
                </summary>
                <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5 pb-2">
                  {week.map((d) => (
                    <div key={d.day} className="contents">
                      <dt className={d.isToday ? 'font-bold' : ''}>{d.day}</dt>
                      <dd className={d.isToday ? 'font-bold' : ''}>{d.hours}</dd>
                    </div>
                  ))}
                </dl>
              </details>
              <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>
                From Google{checked ? `, ${checked}` : ''}. Check before a long trip.
              </p>
            </>
          ) : (
            <p style={{ color: 'var(--color-text-secondary)' }}>
              We don&rsquo;t have opening hours for {r.name} yet.
            </p>
          )}
        </div>
      )}

      <ul className="mt-4 border-t" style={{ borderColor: 'var(--color-border)' }}>
        <li className="border-b" style={{ borderColor: 'var(--color-border)' }}>
          <a href={directionsUrl(r)} target="_blank" rel="noopener noreferrer" className={ROW}>
            <MapPin size={20} aria-hidden="true" className="flex-shrink-0" />
            {r.address ?? 'Directions'}
          </a>
        </li>
        {r.phone && (
          <li className="border-b" style={{ borderColor: 'var(--color-border)' }}>
            <a href={`tel:${r.phone}`} className={ROW}>
              <Phone size={20} aria-hidden="true" className="flex-shrink-0" />
              {r.phone}
            </a>
          </li>
        )}
        {r.website && (
          <li className="border-b" style={{ borderColor: 'var(--color-border)' }}>
            <a href={r.website} target="_blank" rel="noopener noreferrer" className={ROW}>
              <Globe size={20} aria-hidden="true" className="flex-shrink-0" />
              Website and booking
            </a>
          </li>
        )}
      </ul>

      {r.latitude != null && r.longitude != null && process.env.NEXT_PUBLIC_GOOGLE_PLACES_API_KEY && (
        <a
          href={directionsUrl(r)}
          target="_blank"
          rel="noopener noreferrer"
          className="block relative aspect-[4/3] mt-5"
          aria-label={`Directions to ${r.name}`}
        >
          <StaticMapTile
            lat={r.latitude}
            lng={r.longitude}
            label={`Map around ${r.name}`}
            className="absolute inset-0 w-full h-full object-cover"
          />
        </a>
      )}
    </section>
  )
}
