import { describe, expect, it } from 'vitest'
import { weekHours } from './hours'

describe('weekHours', () => {
  const hours = { Sunday: 'Closed', Monday: '11:00 AM – 9:00 PM', Tuesday: '12 to 2:15 PM, 6 to 9:15 PM' }

  it('starts on Monday and writes both stored styles the same way', () => {
    expect(weekHours(hours, 'NY')?.map((d) => [d.day, d.hours])).toEqual([
      ['Monday', '11 AM to 9 PM'],
      ['Tuesday', '12 to 2:15 PM, 6 to 9:15 PM'],
      ['Sunday', 'Closed'],
    ])
  })

  it('uses the day at the restaurant', () => {
    const mondayEarlyUtc = new Date('2026-12-28T05:30:00Z') // Sunday night in California
    const today = (state: string) => weekHours(hours, state, mondayEarlyUtc)?.find((d) => d.isToday)?.day
    expect(today('CA')).toBe('Sunday')
    expect(today('NY')).toBe('Monday')
  })

  it('is null when there is nothing to show', () => {
    expect(weekHours(null, 'NY')).toBeNull()
    expect(weekHours({}, 'NY')).toBeNull()
  })
})
