import { describe, expect, it, vi } from 'vitest'
import {
  PlacesClient,
  PlacesError,
  billingMonthStart,
  buildPatch,
  costUsd,
  isPlaceId,
  nameOverlap,
  noCalls,
  parseHours,
  pickMatch,
  statusPatch,
  statusSlice,
  type Place,
  type RestaurantRow,
} from './places'

const row = (over: Partial<RestaurantRow> = {}): RestaurantRow => ({
  id: '00000000-0000-0000-0000-000000000000',
  name: 'Via Carota',
  address: '51 Grove St',
  neighborhood: 'West Village',
  city: 'New York',
  latitude: 40.7331,
  longitude: -74.0036,
  google_place_id: null,
  google_rating: 4.4,
  google_review_count: 100,
  price_range: 3,
  phone: null,
  website: null,
  hours: null,
  business_status: 'OPERATIONAL',
  flagged_for_removal: false,
  cuisine: 'Italian',
  last_fetched_at: null,
  ...over,
})

const place = (text: string, over: Partial<Place> = {}): Place => ({
  id: `ChIJ${text.replace(/\W/g, '')}`,
  displayName: { text },
  formattedAddress: '51 Grove St, New York, NY 10014, USA',
  location: { latitude: 40.7331, longitude: -74.0036 },
  ...over,
})

const far = { latitude: 40.76, longitude: -73.98 }

describe('isPlaceId', () => {
  it('accepts place ids and rejects Maps feature ids and blanks', () => {
    expect(isPlaceId('ChIJBVtTt5pZwokR48CgdYqHma8')).toBe(true)
    expect(isPlaceId('0x8644cbec2768b4ff:0xe970448740e4baa3')).toBe(false)
    expect(isPlaceId(null)).toBe(false)
  })
})

describe('nameOverlap', () => {
  it('ignores case, accents, apostrophes and generic words', () => {
    expect(nameOverlap("Joe's Pizza", 'Joes Pizza & Grill')).toBe(1)
    expect(nameOverlap('Le Grill de Joël Robuchon', 'Joel Robuchon')).toBe(1)
  })

  it('keeps short and generic-only names comparable', () => {
    expect(nameOverlap('O Ya', 'o ya')).toBe(1)
    expect(nameOverlap('The Grill', 'The Grill')).toBe(1)
    expect(nameOverlap('The Grill', 'Carbone')).toBe(0)
  })
})

describe('pickMatch', () => {
  it('takes the same name at the same spot', () => {
    expect(pickMatch(row(), [place('Other'), place('Via Carota')])?.id).toBe('ChIJViaCarota')
  })

  it('rejects the right name in the wrong place', () => {
    expect(pickMatch(row(), [place('Via Carota', { location: far })])).toBeNull()
  })

  it('rejects a different restaurant at the same address', () => {
    expect(pickMatch(row(), [place('Grove Street Tacos')])).toBeNull()
  })

  it('rejects a neighbour that shares part of the name', () => {
    const nearby = { latitude: 40.7375, longitude: -74.0036 }
    const ours = row({ name: 'Eleven Madison Park' })
    expect(pickMatch(ours, [place('Madison Park Diner', { location: nearby })])).toBeNull()
  })

  it('prefers the closest of several branches', () => {
    const nearby = { latitude: 40.7375, longitude: -74.0036 }
    const branches = [place('Via Carota', { id: 'ChIJb', location: nearby }), place('Via Carota')]
    expect(pickMatch(row(), branches)?.id).toBe('ChIJViaCarota')
  })

  it('needs the same city when we have no coordinates', () => {
    const ours = row({ latitude: null, longitude: null })
    expect(pickMatch(ours, [place('Via Carota')])?.id).toBe('ChIJViaCarota')
    const elsewhere = place('Via Carota', { formattedAddress: '1 Main St, Austin, TX' })
    expect(pickMatch(ours, [elsewhere])).toBeNull()
  })
})

describe('parseHours', () => {
  it('matches the format already stored', () => {
    expect(
      parseHours([
        'Monday: Closed',
        'Tuesday: 12:00\u202f–\u202f2:15\u202fPM, 6:00\u2009–\u20099:15 PM',
        'Friday: 11:00 AM – 9:00 PM',
      ])
    ).toEqual({
      Monday: 'Closed',
      Tuesday: '12 to 2:15 PM, 6 to 9:15 PM',
      Friday: '11 AM to 9 PM',
    })
  })
})

describe('buildPatch', () => {
  it('replaces changed values and leaves out unchanged ones', () => {
    const fresh = place('Via Carota', { rating: 4.6, userRatingCount: 100, priceLevel: 'PRICE_LEVEL_EXPENSIVE' })
    expect(buildPatch(row({ google_place_id: fresh.id }), fresh)).toEqual({ google_rating: 4.6 })
  })

  it('never blanks a value Google left out', () => {
    const ours = row({ google_place_id: 'ChIJViaCarota', phone: '555', hours: { Monday: 'Closed' } })
    expect(buildPatch(ours, place('Via Carota'))).toEqual({})
  })

  it('ignores a different key order in stored hours', () => {
    const ours = row({ google_place_id: 'ChIJViaCarota', hours: { Tuesday: '6 to 9 PM', Monday: 'Closed' } })
    const fresh = place('Via Carota', {
      regularOpeningHours: { weekdayDescriptions: ['Monday: Closed', 'Tuesday: 6:00 – 9:00 PM'] },
    })
    expect(buildPatch(ours, fresh)).toEqual({})
  })

  it('fills missing coordinates but never moves existing ones', () => {
    const moved = place('Via Carota', { location: far })
    expect(buildPatch(row(), moved)).not.toHaveProperty('latitude')
    expect(buildPatch(row({ latitude: null, longitude: null }), moved)).toMatchObject(far)
  })
})

describe('buildPatch cuisine', () => {
  const thai = place('Via Carota', { primaryTypeDisplayName: { text: 'Thai Restaurant' } })

  it('fills a missing cuisine but never replaces one', () => {
    expect(buildPatch(row({ cuisine: null }), thai)).toMatchObject({ cuisine: 'Thai' })
    expect(buildPatch(row(), thai)).not.toHaveProperty('cuisine')
  })

  it('skips types that do not name a cuisine', () => {
    const vague = place('Via Carota', { primaryTypeDisplayName: { text: 'Restaurant' } })
    expect(buildPatch(row({ cuisine: null }), vague)).not.toHaveProperty('cuisine')
  })
})

describe('statusPatch', () => {
  it('flags a place that closed for good, and unflags one that reopened', () => {
    expect(statusPatch(row(), 'CLOSED_PERMANENTLY')).toEqual({
      business_status: 'CLOSED_PERMANENTLY',
      flagged_for_removal: true,
    })
    const closed = row({ business_status: 'CLOSED_PERMANENTLY', flagged_for_removal: true })
    expect(statusPatch(closed, 'OPERATIONAL')).toEqual({
      business_status: 'OPERATIONAL',
      flagged_for_removal: false,
    })
  })

  it('leaves the flag alone for a temporary closure or no change', () => {
    expect(statusPatch(row(), 'CLOSED_TEMPORARILY')).toEqual({ business_status: 'CLOSED_TEMPORARILY' })
    expect(statusPatch(row({ flagged_for_removal: true }), 'OPERATIONAL')).toEqual({})
    expect(statusPatch(row(), undefined)).toEqual({})
  })
})

describe('statusSlice', () => {
  it('checks every restaurant exactly once in a month', () => {
    const rows = Array.from({ length: 300 }, (_, i) => ({ id: `${(i * 7919).toString(16).padStart(8, '0')}-x` }))
    const seen: string[] = []
    for (let day = 1; day <= 31; day++) {
      seen.push(...statusSlice(rows, new Date(Date.UTC(2026, 0, day, 9))).map((r) => r.id))
    }
    expect(seen.sort()).toEqual(rows.map((r) => r.id).sort())
  })
})

describe('cost', () => {
  it('starts the billing month at midnight Pacific', () => {
    expect(billingMonthStart(new Date('2026-12-24T12:00:00Z')).toISOString()).toBe('2026-12-01T08:00:00.000Z')
    expect(billingMonthStart(new Date('2027-01-01T03:00:00Z')).toISOString()).toBe('2026-12-01T08:00:00.000Z')
  })

  it('charges only for calls beyond the free ones', () => {
    expect(costUsd(noCalls(), { details: 1000, status: 5000, search: 5000 })).toBe(0)
    expect(costUsd(noCalls(), { ...noCalls(), details: 3340 })).toBeCloseTo(46.8)
    expect(costUsd({ ...noCalls(), details: 1500 }, { ...noCalls(), details: 100 })).toBeCloseTo(2)
  })
})

describe('PlacesClient', () => {
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })

  it('retries when Google is busy and counts the call once', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(reply(429, {})).mockResolvedValueOnce(reply(200, { id: 'ChIJx' }))
    const google = new PlacesClient('key', fetchImpl, 0)
    expect(await google.details('ChIJx')).toEqual({ id: 'ChIJx' })
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    expect(google.calls).toEqual({ details: 1, status: 0, search: 0 })
  })

  it('reports a rejected key without retrying, and keeps the key out of the URL', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(reply(403, { error: 'denied' }))
    const google = new PlacesClient('secret', fetchImpl, 0)
    await expect(google.status('ChIJx')).rejects.toMatchObject({ status: 403 } satisfies Partial<PlacesError>)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(fetchImpl.mock.calls[0][0]).not.toContain('secret')
  })
})
