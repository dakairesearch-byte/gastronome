const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

const TIME_ZONES: Record<string, string> = {
  CA: 'America/Los_Angeles',
  IL: 'America/Chicago',
  TX: 'America/Chicago',
  NY: 'America/New_York',
  FL: 'America/New_York',
}

export interface DayHours {
  day: string
  hours: string
  isToday: boolean
}

/**
 * The week's hours from Monday, or null when we have none. "Today" is the day
 * at the restaurant, not on the server. Two importers wrote different styles
 * ("11:00 AM – 9:00 PM" and "11 AM to 9 PM"), so both come out as the second.
 */
export function weekHours(hours: unknown, state: string | null, now = new Date()): DayHours[] | null {
  if (!hours || typeof hours !== 'object') return null
  const byDay = hours as Record<string, unknown>
  const today = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    timeZone: TIME_ZONES[state ?? ''] ?? 'America/New_York',
  }).format(now)
  const week = DAYS.filter((day) => typeof byDay[day] === 'string' && byDay[day]).map((day) => ({
    day,
    hours: String(byDay[day])
      .replace(/\s+/g, ' ')
      .replace(/:00/g, '')
      .replace(/ ?[–—] ?/g, ' to ')
      .trim(),
    isToday: day === today,
  }))
  return week.length ? week : null
}
