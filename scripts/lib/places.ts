/**
 * Google Places (New): the calls, matching rules and field mapping behind
 * scripts/refreshGoogle.ts. Everything except `PlacesClient` is pure, so the
 * rules that decide what gets written are covered by places.test.ts.
 */

/** Google bills per call, by the most expensive field asked for. */
export type Sku = 'details' | 'status' | 'search'

/**
 * Free calls per month, and the price per 1,000 after that. Checked
 * 2026-12-24 against
 * https://developers.google.com/maps/billing-and-pricing/pricing
 */
export const SKUS: Record<Sku, { free: number; usdPer1000: number; fields: string }> = {
  // Place Details Enterprise
  details: {
    free: 1000,
    usdPer1000: 20,
    fields:
      'id,displayName,primaryTypeDisplayName,businessStatus,location,rating,userRatingCount,priceLevel,' +
      'websiteUri,nationalPhoneNumber,regularOpeningHours.weekdayDescriptions',
  },
  // Place Details Pro
  status: { free: 5000, usdPer1000: 17, fields: 'id,businessStatus' },
  // Text Search Pro
  search: {
    free: 5000,
    usdPer1000: 32,
    fields: 'places.id,places.displayName,places.formattedAddress,places.location,places.businessStatus',
  },
}

export type Place = {
  id: string
  displayName?: { text?: string }
  primaryTypeDisplayName?: { text?: string }
  formattedAddress?: string
  location?: { latitude: number; longitude: number }
  businessStatus?: string
  rating?: number
  userRatingCount?: number
  priceLevel?: string
  websiteUri?: string
  nationalPhoneNumber?: string
  regularOpeningHours?: { weekdayDescriptions?: string[] }
}

export type RestaurantRow = {
  id: string
  name: string
  address: string | null
  neighborhood: string | null
  city: string | null
  latitude: number | null
  longitude: number | null
  google_place_id: string | null
  google_rating: number | null
  google_review_count: number | null
  price_range: number | null
  phone: string | null
  website: string | null
  hours: Record<string, string> | null
  business_status: string | null
  flagged_for_removal: boolean
  cuisine: string | null
  last_fetched_at: string | null
}

export type RestaurantPatch = Partial<Omit<RestaurantRow, 'id' | 'name'>>

// ---------------- Place ids ----------------

/** Older imports stored Maps feature ids (`0x…:0x…`), which the API rejects. */
export function isPlaceId(id: string | null): id is string {
  return !!id && /^ChIJ[\w-]+$/.test(id)
}

// ---------------- Matching ----------------

/** Words too common in restaurant names to tell two places apart. */
const GENERIC_WORDS = new Set(
  ('the a an and of at in on by la le el los las il lo da de di ' +
    'restaurant restaurante ristorante bar grill kitchen cafe caffe house room').split(' ')
)

export function nameWords(name: string): Set<string> {
  const words = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
  const distinctive = words.filter((w) => !GENERIC_WORDS.has(w))
  return new Set(distinctive.length ? distinctive : words)
}

/** Share of our name's words that also appear in theirs, 0 to 1. */
export function nameOverlap(ours: string, theirs: string): number {
  const a = nameWords(ours)
  const b = nameWords(theirs)
  if (!a.size) return 0
  return [...a].filter((w) => b.has(w)).length / a.size
}

export function distanceKm(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number }
): number {
  const rad = (deg: number) => (deg * Math.PI) / 180
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) *
      Math.cos(rad(b.latitude)) *
      Math.sin(rad(b.longitude - a.longitude) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

/**
 * Pick the search result that is this restaurant, or null.
 *
 * A wrong match shows another restaurant's rating under this one's name, so
 * both the name and the place must agree: most of the name within 1 km, or
 * half of it at the same address. A restaurant without coordinates needs most
 * of the name and the same city.
 */
export function pickMatch(row: RestaurantRow, places: Place[]): Place | null {
  const accepted = places
    .map((place) => {
      const overlap = nameOverlap(row.name, place.displayName?.text ?? '')
      if (row.latitude != null && row.longitude != null && place.location) {
        const km = distanceKm({ latitude: row.latitude, longitude: row.longitude }, place.location)
        const ok = (overlap >= 0.75 && km <= 1) || (overlap >= 0.5 && km <= 0.1)
        return { place, overlap, km, ok }
      }
      const sameCity =
        !!row.city && !!place.formattedAddress?.toLowerCase().includes(row.city.toLowerCase())
      return { place, overlap, km: 0, ok: overlap >= 0.75 && sameCity }
    })
    .filter((c) => c.ok)
  accepted.sort((a, b) => b.overlap - a.overlap || a.km - b.km)
  return accepted[0]?.place ?? null
}

// ---------------- Mapping ----------------

const PRICE: Record<string, number> = {
  PRICE_LEVEL_INEXPENSIVE: 1,
  PRICE_LEVEL_MODERATE: 2,
  PRICE_LEVEL_EXPENSIVE: 3,
  PRICE_LEVEL_VERY_EXPENSIVE: 4,
}

/** `["Monday: 11:00 AM – 9:00 PM"]` → `{ Monday: "11 AM to 9 PM" }`, as stored today. */
export function parseHours(lines: string[]): Record<string, string> {
  const hours: Record<string, string> = {}
  for (const line of lines) {
    const i = line.indexOf(':')
    if (i < 1) continue
    hours[line.slice(0, i).trim()] = line
      .slice(i + 1)
      .replace(/\s+/g, ' ')
      .replace(/:00/g, '')
      .replace(/ ?[–—] ?/g, ' to ')
      .trim()
  }
  return hours
}

/** `Italian Restaurant` → `Italian`. Anything vaguer says too little to use. */
export function cuisineFrom(place: Place): string | undefined {
  return place.primaryTypeDisplayName?.text?.match(/^(.+) Restaurant$/)?.[1]
}

/**
 * A place that closes for good is also flagged, which is what search and
 * checklists hide by. The flag comes off if Google says it reopened.
 */
export function statusPatch(row: RestaurantRow, status: string | undefined): RestaurantPatch {
  if (!status || status === row.business_status) return {}
  if (status === 'CLOSED_PERMANENTLY') return { business_status: status, flagged_for_removal: true }
  if (row.business_status === 'CLOSED_PERMANENTLY') {
    return { business_status: status, flagged_for_removal: false }
  }
  return { business_status: status }
}

const sortedJson = (value: unknown) =>
  value && typeof value === 'object'
    ? JSON.stringify(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)))
    : JSON.stringify(value)

/**
 * The columns whose value should change. Google's current value replaces ours,
 * but a field missing from the response never blanks one we have, and
 * cuisine and coordinates are only filled in, never replaced.
 */
export function buildPatch(row: RestaurantRow, place: Place): RestaurantPatch {
  const next: RestaurantPatch = {
    ...statusPatch(row, place.businessStatus),
    google_place_id: place.id,
    google_rating: place.rating,
    google_review_count: place.userRatingCount,
    price_range: place.priceLevel ? PRICE[place.priceLevel] : undefined,
    phone: place.nationalPhoneNumber,
    website: place.websiteUri,
  }
  const lines = place.regularOpeningHours?.weekdayDescriptions
  if (lines?.length) next.hours = parseHours(lines)
  if (!row.cuisine) next.cuisine = cuisineFrom(place)
  if (place.location && (row.latitude == null || row.longitude == null)) {
    next.latitude = place.location.latitude
    next.longitude = place.location.longitude
  }
  return Object.fromEntries(
    Object.entries(next).filter(
      ([column, value]) =>
        value !== undefined && sortedJson(value) !== sortedJson(row[column as keyof RestaurantRow])
    )
  )
}

// ---------------- Scheduling and cost ----------------

export const STATUS_CYCLE_DAYS = 28

/**
 * Restaurants whose open/closed status is checked on `date`. Each id belongs
 * to one day of the month, so every place is checked monthly without storing
 * a cursor. Days 29 to 31 check nothing.
 */
export function statusSlice<T extends { id: string }>(rows: T[], date: Date): T[] {
  const day = date.getUTCDate() - 1
  return rows.filter((r) => parseInt(r.id.slice(0, 8), 16) % STATUS_CYCLE_DAYS === day)
}

/** Google's free calls reset at midnight Pacific on the 1st. */
export function billingMonthStart(now: Date): Date {
  const pacific = new Date(now.getTime() - 8 * 3_600_000)
  return new Date(Date.UTC(pacific.getUTCFullYear(), pacific.getUTCMonth(), 1, 8))
}

export type Calls = Record<Sku, number>
export const noCalls = (): Calls => ({ details: 0, status: 0, search: 0 })

/** Cost in USD of `calls` more calls after `used` this month. */
export function costUsd(used: Calls, calls: Calls): number {
  return (Object.keys(SKUS) as Sku[]).reduce((sum, sku) => {
    const { free, usdPer1000 } = SKUS[sku]
    const billable = Math.max(0, used[sku] + calls[sku] - free) - Math.max(0, used[sku] - free)
    return sum + (billable * usdPer1000) / 1000
  }, 0)
}

// ---------------- API ----------------

export class PlacesError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message)
  }
}

export class PlacesClient {
  readonly calls = noCalls()

  constructor(
    private readonly key: string,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly pauseMs = 100
  ) {}

  details(placeId: string): Promise<Place> {
    return this.request('details', `places/${encodeURIComponent(placeId)}`)
  }

  status(placeId: string): Promise<Place> {
    return this.request('status', `places/${encodeURIComponent(placeId)}`)
  }

  async search(row: RestaurantRow): Promise<Place[]> {
    const where = row.address || [row.neighborhood, row.city].filter(Boolean).join(', ')
    const body: Record<string, unknown> = { textQuery: `${row.name}, ${where}`, pageSize: 5 }
    if (row.latitude != null && row.longitude != null) {
      body.locationBias = {
        circle: { center: { latitude: row.latitude, longitude: row.longitude }, radius: 1000 },
      }
    }
    const res = await this.request<{ places?: Place[] }>('search', 'places:searchText', body)
    return res.places ?? []
  }

  private async request<T>(sku: Sku, path: string, body?: unknown): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, this.pauseMs * attempt ** 2))
      const res = await this.fetchImpl(`https://places.googleapis.com/v1/${path}`, {
        method: body ? 'POST' : 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': this.key,
          'X-Goog-FieldMask': SKUS[sku].fields,
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(20_000),
      })
      if (res.ok) {
        this.calls[sku]++
        return (await res.json()) as T
      }
      if ((res.status === 429 || res.status >= 500) && attempt < 4) continue
      throw new PlacesError(res.status, `Google ${res.status}: ${(await res.text()).slice(0, 300)}`)
    }
  }
}
