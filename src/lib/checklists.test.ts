import { describe, expect, it } from 'vitest'
import { groupChecklists, listTypesOf, parseSlug, buildSlug, resolvePlace } from './checklists'
import { metroOf, townsIn } from './metros'

const place = (city: string, state: string, over: object = {}) => ({
  city,
  state,
  eater_38: false,
  michelin_stars: null,
  michelin_designation: null,
  ...over,
})
const times = <T,>(n: number, value: T) => Array.from({ length: n }, () => value)

describe('metroOf', () => {
  it('puts boroughs and suburbs under their metro', () => {
    expect(metroOf({ city: 'Brooklyn', state: 'NY' })).toBe('New York')
    expect(metroOf({ city: 'Yountville', state: 'CA' })).toBe('Napa and Sonoma')
  })

  it('tells towns that share a name apart by state', () => {
    expect(metroOf({ city: 'Woodside', state: 'NY' })).toBe('New York')
    expect(metroOf({ city: 'Woodside', state: 'CA' })).toBe('San Francisco')
  })

  it('leaves metros and unknown towns as they are', () => {
    expect(metroOf({ city: 'Chicago', state: 'IL' })).toBe('Chicago')
    expect(metroOf({ city: 'Pecos', state: 'TX' })).toBe('Pecos')
  })
})

describe('slugs', () => {
  it('round-trip for every metro', () => {
    for (const metro of ['New York', 'Napa and Sonoma']) {
      const parsed = parseSlug(buildSlug(metro, 'michelin'))
      expect(parsed?.type).toBe('michelin')
      expect(resolvePlace(parsed!.citySlug)).toEqual({ metro, moved: false })
    }
  })

  it('send an old borough address to its metro', () => {
    expect(resolvePlace('brooklyn')).toEqual({ metro: 'New York', moved: true })
    expect(resolvePlace('st-helena')).toEqual({ metro: 'Napa and Sonoma', moved: true })
  })
})

describe('listTypesOf', () => {
  it('counts a restaurant once on each list it is on', () => {
    expect(listTypesOf(place('Austin', 'TX', { eater_38: true, michelin_stars: 1 }))).toEqual([
      'eater38',
      'michelin',
    ])
    expect(listTypesOf(place('Austin', 'TX', { michelin_designation: 'bib_gourmand' }))).toEqual(['bib'])
    expect(listTypesOf(place('Austin', 'TX'))).toEqual([])
  })
})

describe('groupChecklists', () => {
  const starred = { michelin_stars: 1 }

  it('adds suburbs to the metro total and puts the biggest metro first', () => {
    const rows = [
      ...times(3, place('Austin', 'TX', starred)),
      ...times(2, place('New York', 'NY', starred)),
      ...times(4, place('Brooklyn', 'NY', starred)),
    ]
    expect(groupChecklists(rows)).toEqual([
      { metro: 'New York', lists: [{ type: 'michelin', total: 6 }] },
      { metro: 'Austin', lists: [{ type: 'michelin', total: 3 }] },
    ])
  })

  it('leaves out lists too short to be worth ticking off', () => {
    expect(groupChecklists(times(2, place('Elk', 'CA', starred)))).toEqual([])
  })
})

describe('townsIn', () => {
  it('includes the metro itself', () => {
    expect(townsIn('Chicago')).toContain('Chicago')
    expect(townsIn('Pecos')).toEqual(['Pecos'])
  })
})
