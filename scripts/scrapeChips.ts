/**
 * Refresh the dishes Google reviewers mention most ("people often mention"),
 * using the Google Maps scraper on Apify. computeTopDishesFromChips.ts turns
 * them into the ranked dishes that search and restaurant pages show.
 *
 *   npx tsx scripts/scrapeChips.ts --limit=8                  # try it: prints, saves nothing
 *   npx tsx scripts/scrapeChips.ts --limit=1000 --write       # refresh the 1,000 oldest
 *   npx tsx scripts/computeTopDishesFromChips.ts --write      # then rank
 *
 *   --limit=N    restaurants to scrape, never-scraped first, then oldest
 *   --max-usd=N  Apify stops the run at this cost (default 5, the free monthly credit)
 *   --write      save; without it the results are only printed, but Apify still charges
 *
 * Needs APIFY_API_TOKEN, and SUPABASE_SERVICE_ROLE_KEY to save.
 */
import { parseArgs } from 'node:util'
import { loadEnv, requireEnv, supabaseFor } from './lib/env'

const ACTOR = 'compass~crawler-google-places'
const LOG_SOURCE = 'google_chips'
const MAX_CHIPS = 25

/** Common review keywords that are about the visit, not a dish. */
const NOT_DISHES = new Set(
  (
    'wait time|long lines|line|lines|prices|price|service|staff|atmosphere|ambiance|ambience|' +
    'reservation|reservations|portion|portions|portion size|vibe|vibes|music|decor|parking|' +
    'bathroom|restroom|customer service|experience|quality|value|location|view|patio|brunch|' +
    'lunch|dinner|breakfast|happy hour|menu|food|meal|wine list|drinks|cocktails|bar|crowd|' +
    'date night|birthday|tourists|cash only|take out|takeout|delivery|seating|tables|waiter|' +
    'waitress|server|hostess|manager|owner|chef|kitchen|prices are reasonable'
  ).split('|')
)

type Tag = { title?: string; count?: number }
type ApifyPlace = { placeId?: string; inputPlaceId?: string; reviewsTags?: Tag[] }
type Target = { id: string; name: string; google_place_id: string }

const { values: args } = parseArgs({
  options: {
    limit: { type: 'string', default: '8' },
    'max-usd': { type: 'string', default: '5' },
    write: { type: 'boolean', default: false },
  },
})
const LIMIT = Number(args.limit)
const MAX_USD = Number(args['max-usd'])
if (!Number.isInteger(LIMIT) || LIMIT < 1) throw new Error('--limit must be a positive whole number')
if (!(MAX_USD > 0)) throw new Error('--max-usd must be a positive number')

loadEnv()
const TOKEN = requireEnv('APIFY_API_TOKEN')
const sb = supabaseFor(args.write ? 'write' : 'read')

async function loadAll<T>(
  table: string,
  columns: string,
  filters: Record<string, string | boolean> = {}
): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb
      .from(table)
      .select(columns)
      .match(filters)
      .order('id')
      .range(from, from + 999)
      .returns<T[]>()
    if (error) throw new Error(`loading ${table}: ${error.message}`)
    rows.push(...data)
    if (data.length < 1000) return rows
  }
}

/** Never-scraped restaurants first, then those scraped longest ago. */
async function nextTargets(): Promise<Target[]> {
  const [restaurants, chips, logs] = await Promise.all([
    loadAll<Target>('restaurants', 'id,name,google_place_id', {
      business_status: 'OPERATIONAL',
      flagged_for_removal: false,
    }),
    loadAll<{ restaurant_id: string; at: string }>('restaurant_google_chips', 'restaurant_id,at:scraped_at'),
    // Places without any dish keywords leave no chips, only a log row.
    loadAll<{ restaurant_id: string; at: string }>('fetch_logs', 'restaurant_id,at:started_at', {
      source: LOG_SOURCE,
    }),
  ])
  const last = new Map<string, string>()
  for (const { restaurant_id, at } of [...chips, ...logs]) {
    if (at > (last.get(restaurant_id) ?? '')) last.set(restaurant_id, at)
  }
  return restaurants
    .filter((r) => r.google_place_id?.startsWith('ChIJ'))
    .sort((a, b) => (last.get(a.id) ?? '').localeCompare(last.get(b.id) ?? ''))
    .slice(0, LIMIT)
}

async function apify<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`https://api.apify.com/v2/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) throw new Error(`Apify ${res.status}: ${(await res.text()).slice(0, 300)}`)
  return (await res.json()) as T
}

async function scrape(placeIds: string[]): Promise<ApifyPlace[]> {
  type Run = { data: { id: string; status: string; defaultDatasetId: string; usageTotalUsd?: number } }
  let { data: run } = await apify<Run>(`acts/${ACTOR}/runs?maxTotalChargeUsd=${MAX_USD}`, {
    placeIds,
    language: 'en',
    scrapePlaceDetailPage: true,
    maxReviews: 0,
    maxImages: 0,
    maxQuestions: 0,
  })
  console.log(`[chips] Apify run ${run.id} started for ${placeIds.length} places`)
  while (['READY', 'RUNNING', 'TIMING-OUT', 'ABORTING'].includes(run.status)) {
    await new Promise((resolve) => setTimeout(resolve, 15_000))
    run = (await apify<Run>(`actor-runs/${run.id}`)).data
  }
  console.log(`[chips] run ${run.status}, cost $${run.usageTotalUsd?.toFixed(2) ?? '?'}`)
  // A run that hit the cost cap still leaves usable results.
  const places: ApifyPlace[] = []
  for (let offset = 0; ; offset += 1000) {
    const page = await apify<ApifyPlace[]>(
      `datasets/${run.defaultDatasetId}/items?clean=true&limit=1000&offset=${offset}`
    )
    places.push(...page)
    if (page.length < 1000) return places
  }
}

async function main() {
  const targets = await nextTargets()
  const byPlaceId = new Map(targets.map((t) => [t.google_place_id, t]))
  const startedAt = new Date().toISOString()
  const places = await scrape([...byPlaceId.keys()])

  if (!places.some((p) => p.reviewsTags?.length)) {
    throw new Error('no place came back with review keywords; nothing saved')
  }

  let saved = 0
  let without = 0
  for (const place of places) {
    const target = byPlaceId.get(place.inputPlaceId ?? '') ?? byPlaceId.get(place.placeId ?? '')
    if (!target) continue
    const chips = (place.reviewsTags ?? [])
      .filter((t): t is Tag & { title: string } => !!t.title)
      .map((t) => ({ raw: t.title, keyword: t.title.toLowerCase().trim(), count: t.count ?? 0 }))
      .filter(({ keyword }) => /^(?!\d+$).{2,40}$/.test(keyword) && !NOT_DISHES.has(keyword))
      .slice(0, MAX_CHIPS)
    if (chips.length) saved++
    else without++
    if (!args.write) {
      console.log(`  ${target.name}: ${chips.map((c) => `${c.keyword} ${c.count}`).join(', ') || 'no dishes'}`)
      continue
    }

    // Add the new chips before removing the old, so a failure never leaves none.
    if (chips.length) {
      const { error } = await sb.from('restaurant_google_chips').insert(
        chips.map((c) => ({
          restaurant_id: target.id,
          keyword: c.keyword,
          raw_keyword: c.raw,
          google_count: c.count,
          scraped_at: new Date().toISOString(),
        }))
      )
      if (error) throw new Error(`saving chips for ${target.name}: ${error.message}`)
      const { error: oldError } = await sb
        .from('restaurant_google_chips')
        .delete()
        .eq('restaurant_id', target.id)
        .lt('scraped_at', startedAt)
      if (oldError) throw new Error(`removing old chips for ${target.name}: ${oldError.message}`)
    }
    const { error } = await sb.from('fetch_logs').insert({
      source: LOG_SOURCE,
      status: 'success',
      restaurant_id: target.id,
      metadata: { chips: chips.length },
      started_at: startedAt,
      completed_at: new Date().toISOString(),
    })
    if (error) throw new Error(`logging ${target.name}: ${error.message}`)
  }
  console.log(
    `[chips] ${args.write ? 'saved' : 'found'} dishes for ${saved} restaurants; ` +
      `${without} had none; ${targets.length - saved - without} did not come back`
  )
}

main().catch((e) => {
  console.error('[chips] FAILED:', e instanceof Error ? e.message : e)
  process.exitCode = 1
})
