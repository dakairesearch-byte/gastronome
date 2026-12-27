import { METRO_NAMES, metroOf, townsIn } from './metros'

/**
 * checklists.ts — data helpers for editorial checklist quests.
 *
 * Three list types per metro area (derived from existing accolade flags):
 *   - eater38:    restaurants where eater_38 = true
 *   - michelin:   restaurants where michelin_stars > 0
 *   - bib:        restaurants where michelin_designation = 'bib_gourmand'
 *
 * "Tried" = the authenticated user has a row in `reviews` for that restaurant
 *   (rating may be null — a bare Been via submit_verdict counts).
 *
 * Progress is computed server-side when user is known, client-side-fetched
 * when the user state resolves on the client.
 */

export type ChecklistType = 'eater38' | 'michelin' | 'bib'

export interface ChecklistMeta {
  type: ChecklistType
  /** URL slug, e.g. "new-york-eater-38" */
  slug: string
  city: string
  title: string
  subtitle: string
  /** Hex color for the accent ring / badge */
  color: string
  /** Tailwind-compatible bg class for the badge pill */
  bgClass: string
  textClass: string
}

/** Canonical checklist definitions. */
const CHECKLIST_TYPES: Record<ChecklistType, {
  title: (city: string) => string
  subtitle: (city: string) => string
  color: string
  bgClass: string
  textClass: string
}> = {
  eater38: {
    title: (city) => `${city} Eater 38`,
    subtitle: () => "The most essential restaurants according to Eater's editors.",
    color: '#be185d', // pink-700
    bgClass: 'bg-pink-50',
    textClass: 'text-pink-700',
  },
  michelin: {
    title: (city) => `${city} Michelin Stars`,
    subtitle: () => "Restaurants holding at least one Michelin star.",
    color: '#dc2626', // red-600
    bgClass: 'bg-red-50',
    textClass: 'text-red-700',
  },
  bib: {
    title: (city) => `${city} Bib Gourmand`,
    subtitle: () => "Michelin Bib Gourmand — exceptional food at moderate prices.",
    color: '#b45309', // amber-700
    bgClass: 'bg-amber-50',
    textClass: 'text-amber-700',
  },
}

const placeSlug = (place: string) => place.toLowerCase().replace(/[^a-z0-9]+/g, '-')

/** Build a slug from city + type, e.g. "new-york-eater-38" */
export function buildSlug(city: string, type: ChecklistType): string {
  const citySlug = placeSlug(city)
  const typePart = type === 'eater38' ? 'eater-38' : type === 'michelin' ? 'michelin-stars' : 'bib-gourmand'
  return `${citySlug}-${typePart}`
}

/** Reverse a slug into { city, type } (best-effort, server queries validate). */
export function parseSlug(slug: string): { citySlug: string; type: ChecklistType } | null {
  if (slug.endsWith('-eater-38')) {
    return { citySlug: slug.slice(0, -'-eater-38'.length), type: 'eater38' }
  }
  if (slug.endsWith('-michelin-stars')) {
    return { citySlug: slug.slice(0, -'-michelin-stars'.length), type: 'michelin' }
  }
  if (slug.endsWith('-bib-gourmand')) {
    return { citySlug: slug.slice(0, -'-bib-gourmand'.length), type: 'bib' }
  }
  return null
}

export function checklistMeta(city: string, type: ChecklistType): ChecklistMeta {
  const def = CHECKLIST_TYPES[type]
  return {
    type,
    slug: buildSlug(city, type),
    city,
    title: def.title(city),
    subtitle: def.subtitle(city),
    color: def.color,
    bgClass: def.bgClass,
    textClass: def.textClass,
  }
}

type AwardFields = Pick<
  ChecklistRestaurant,
  'eater_38' | 'michelin_stars' | 'michelin_designation'
>

/** The lists a restaurant is on, in display order. */
export function listTypesOf(r: AwardFields): ChecklistType[] {
  const types: ChecklistType[] = []
  if (r.eater_38) types.push('eater38')
  if ((r.michelin_stars ?? 0) > 0) types.push('michelin')
  if (r.michelin_designation === 'bib_gourmand') types.push('bib')
  return types
}

/** Shorter lists are left off the index. */
const MIN_LIST_LENGTH = 3

export interface MetroChecklists {
  metro: string
  lists: { type: ChecklistType; total: number }[]
}

/** Lists per metro, the metro with the most places first. */
export function groupChecklists(
  rows: (AwardFields & { city: string | null; state: string | null })[]
): MetroChecklists[] {
  const totals = new Map<string, Record<ChecklistType, number>>()
  for (const row of rows) {
    if (!row.city) continue
    const metro = metroOf({ city: row.city, state: row.state })
    const counts = totals.get(metro) ?? { eater38: 0, michelin: 0, bib: 0 }
    for (const type of listTypesOf(row)) counts[type]++
    totals.set(metro, counts)
  }
  const size = (m: MetroChecklists) => m.lists.reduce((sum, l) => sum + l.total, 0)
  return [...totals]
    .map(([metro, counts]) => ({
      metro,
      lists: (Object.keys(counts) as ChecklistType[])
        .map((type) => ({ type, total: counts[type] }))
        .filter((l) => l.total >= MIN_LIST_LENGTH),
    }))
    .filter((m) => m.lists.length > 0)
    .sort((a, b) => size(b) - size(a) || a.metro.localeCompare(b.metro))
}

/**
 * The metro behind the place part of a slug. `moved` means the slug names a
 * town that is now part of a metro list, so the address should redirect.
 */
export function resolvePlace(slug: string): { metro: string; moved: boolean } {
  const metro = METRO_NAMES.find((name) => placeSlug(name) === slug)
  if (metro) return { metro, moved: false }
  const parent = METRO_NAMES.find((name) => townsIn(name).some((town) => placeSlug(town) === slug))
  if (parent) return { metro: parent, moved: true }
  const words = slug.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1))
  return { metro: words.join(' '), moved: false }
}

/** Minimal restaurant row needed for checklist display. */
export interface ChecklistRestaurant {
  id: string
  name: string
  city: string | null
  state: string | null
  neighborhood: string | null
  cuisine: string | null
  michelin_stars: number | null
  michelin_designation: string | null
  eater_38: boolean | null
  google_rating: number | null
  photo_url: string | null
  google_photo_url: string | null
}
