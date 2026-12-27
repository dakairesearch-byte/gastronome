import { Award, Star, Utensils, type LucideIcon } from 'lucide-react'
import type { Restaurant } from '@/types/database'

const DESIGNATIONS: Record<string, string> = {
  bib_gourmand: 'Bib Gourmand',
  recommended: 'Michelin recommended',
  selected: 'Michelin selected',
}

type Badge = { label: string; about: string; icon: LucideIcon; href?: string | null }

function badgesFor(r: Restaurant): Badge[] {
  const badges: Badge[] = []
  const stars = r.michelin_stars ?? 0
  if (stars > 0) {
    badges.push({
      label: `${stars} Michelin ${stars === 1 ? 'star' : 'stars'}`,
      about: "Awarded by the Michelin Guide for exceptional cooking.",
      icon: Star,
      href: r.michelin_url,
    })
  } else if (r.michelin_designation && DESIGNATIONS[r.michelin_designation]) {
    badges.push({
      label: DESIGNATIONS[r.michelin_designation],
      about: 'Listed by the Michelin Guide.',
      icon: Star,
      href: r.michelin_url,
    })
  }
  if (r.james_beard_winner) {
    badges.push({ label: 'James Beard winner', about: 'Won a James Beard Foundation award.', icon: Award })
  }
  if (r.eater_38) {
    badges.push({ label: 'Eater 38', about: "On Eater's list of essential restaurants in this city.", icon: Utensils })
  }
  return badges
}

export default function AccoladesBadges({
  restaurant,
  maxBadges,
  linked = false,
}: {
  restaurant: Restaurant
  maxBadges?: number
  /** Link badges to their source. Must be off inside a card that is itself a
   *  link: nested <a> tags are invalid HTML and break hydration. */
  linked?: boolean
}) {
  const badges = badgesFor(restaurant)
  if (badges.length === 0) return null
  const visible = badges.slice(0, maxBadges)
  const hidden = badges.length - visible.length

  return (
    <ul className="flex flex-wrap items-center gap-1.5">
      {visible.map(({ label, about, icon: Icon, href }) => {
        const badge = (
          <span
            title={about}
            className="inline-flex items-center gap-1.5 px-2 py-1 text-sm leading-tight font-semibold"
            style={{ backgroundColor: 'var(--color-sky-soft)', color: 'var(--color-ink)' }}
          >
            <Icon size={14} aria-hidden="true" style={{ color: 'var(--color-crumb)' }} />
            {label}
          </span>
        )
        return (
          <li key={label}>
            {linked && href ? (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {badge}
              </a>
            ) : (
              badge
            )}
          </li>
        )
      })}
      {hidden > 0 && (
        <li className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>
          {hidden} more
        </li>
      )}
    </ul>
  )
}
