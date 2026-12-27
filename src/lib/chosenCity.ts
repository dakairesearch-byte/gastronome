import 'server-only'
import { cookies } from 'next/headers'
import { CITY_COOKIE } from './city'

/** The city the visitor last picked in the header, or null. */
export async function getChosenCity(): Promise<string | null> {
  return (await cookies()).get(CITY_COOKIE)?.value.trim() || null
}
