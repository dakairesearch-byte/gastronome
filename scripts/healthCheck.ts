/**
 * Pipeline health check. Run after the nightly refresh so a job that
 * quietly stopped working fails loudly instead of going unnoticed.
 *
 *   npx tsx scripts/healthCheck.ts
 *
 * Exits non-zero if any assertion fails (suitable for cron / CI alerting).
 */
import { loadEnv, supabaseFor } from './lib/env'

loadEnv()
const sb = supabaseFor('read')

// The Google refresh runs nightly, dish ranking weekly.
const GOOGLE_STALE_HOURS = Number(process.env.GOOGLE_STALE_HOURS ?? 36)
const DISHES_STALE_HOURS = Number(process.env.DISHES_STALE_HOURS ?? 9 * 24)
const MIN_RESTAURANTS = Number(process.env.MIN_RESTAURANTS ?? 100)
const MAX_NULL_RATING_PCT = Number(process.env.MAX_NULL_RATING_PCT ?? 60)

const failures: string[] = []
const warnings: string[] = []

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function count(table: string, filter?: (q: any) => any): Promise<number> {
  let q = sb.from(table).select('id', { count: 'exact', head: true })
  if (filter) q = filter(q)
  const { count: c, error } = await q
  if (error) {
    failures.push(`count(${table}) failed: ${error.message}`)
    return -1
  }
  return c ?? 0
}

async function main() {
  console.log('[health] running pipeline health check...\n')

  // 1. Core table is populated.
  const restaurants = await count('restaurants')
  if (restaurants >= 0 && restaurants < MIN_RESTAURANTS) {
    failures.push(`restaurants=${restaurants} below floor ${MIN_RESTAURANTS}`)
  }
  console.log(`  restaurants: ${restaurants}`)

  // 2. Ratings aren't overwhelmingly null (a broken enrich wipes/skips them).
  const nullRating = await count('restaurants', (q) => q.is('google_rating', null))
  if (restaurants > 0 && nullRating >= 0) {
    const pct = Math.round((nullRating / restaurants) * 100)
    console.log(`  null google_rating: ${pct}%`)
    if (pct > MAX_NULL_RATING_PCT) {
      failures.push(`null google_rating ${pct}% exceeds ${MAX_NULL_RATING_PCT}%`)
    }
  }

  // 3. Top dishes exist (the dish ranking ran).
  const topDishes = await count('restaurant_top_dishes')
  console.log(`  restaurant_top_dishes: ${topDishes}`)
  if (topDishes === 0) failures.push('restaurant_top_dishes is empty')

  // 4. The most recent top-dishes computation isn't stale.
  const { data: latestDish } = await sb
    .from('restaurant_top_dishes')
    .select('computed_at')
    .order('computed_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (latestDish?.computed_at) {
    const ageH = (Date.now() - new Date(latestDish.computed_at).getTime()) / 3.6e6
    console.log(`  top_dishes computed_at age: ${ageH.toFixed(1)}h`)
    if (ageH > DISHES_STALE_HOURS) warnings.push(`top_dishes stale (${ageH.toFixed(1)}h > ${DISHES_STALE_HOURS}h)`)
  } else {
    warnings.push('no top_dishes computed_at found')
  }

  // 5. The Google refresh really succeeded lately.
  const { data: lastRefresh, error: logError } = await sb
    .from('fetch_logs')
    .select('started_at')
    .eq('source', 'google_refresh')
    .eq('status', 'success')
    .order('started_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (logError) {
    failures.push(`reading fetch_logs failed: ${logError.message}`)
  } else if (!lastRefresh) {
    failures.push('the Google refresh has never succeeded (reading fetch_logs needs the service-role key)')
  } else {
    const ageH = (Date.now() - new Date(lastRefresh.started_at).getTime()) / 3.6e6
    console.log(`  last Google refresh: ${ageH.toFixed(1)}h ago`)
    if (ageH > GOOGLE_STALE_HOURS) failures.push(`no Google refresh in ${ageH.toFixed(1)}h`)
  }

  console.log('')
  for (const w of warnings) console.warn(`  ⚠ WARN: ${w}`)
  for (const f of failures) console.error(`  ✗ FAIL: ${f}`)

  if (failures.length > 0) {
    console.error(`\n[health] ${failures.length} failure(s). Pipeline is unhealthy.`)
    process.exit(1)
  }
  console.log(`\n[health] OK${warnings.length ? ` (${warnings.length} warning(s))` : ''}.`)
}

main().catch((e) => {
  console.error('[health] crashed:', e)
  process.exit(1)
})
