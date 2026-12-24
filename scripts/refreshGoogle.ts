/**
 * Refresh restaurants from Google Places: ratings, review counts, hours,
 * phone, website, price, and whether the place is still open.
 *
 *   npx tsx scripts/refreshGoogle.ts --match=30 --details=30 --status          # dry run
 *   npx tsx scripts/refreshGoogle.ts --match=30 --details=30 --status --write  # nightly job
 *   npx tsx scripts/refreshGoogle.ts --match=1000 --write                      # find every missing id, free
 *   npx tsx scripts/refreshGoogle.ts --details=4000 --allow-paid --write       # refresh all now, about $50
 *
 *   --match=N    find the Google id of N restaurants that lack a usable one
 *   --details=N  refresh the N restaurants refreshed longest ago
 *   --status     check open/closed for today's 1/28 of the catalog (=all for everything)
 *   --write      save; without it nothing is written, though Google still counts the calls
 *   --allow-paid go past Google's free monthly calls
 *
 * It never deletes a restaurant and never blanks a value. Old values of every
 * changed row go to tmp/refresh-google-<time>.jsonl. Each run adds a
 * fetch_logs row, which is also how the next run knows this month's usage.
 *
 * Exits 1 if the key is rejected or more than a fifth of the calls fail.
 */
import * as fs from 'node:fs'
import { parseArgs } from 'node:util'
import { loadEnv, requireEnv, supabaseFor } from './lib/env'
import {
  PlacesClient,
  PlacesError,
  SKUS,
  billingMonthStart,
  buildPatch,
  costUsd,
  isPlaceId,
  nameOverlap,
  noCalls,
  pickMatch,
  statusSlice,
  type Calls,
  type RestaurantPatch,
  type RestaurantRow,
  type Sku,
} from './lib/places'

const LOG_SOURCE = 'google_refresh'
const COLUMNS =
  'id,name,address,neighborhood,city,latitude,longitude,google_place_id,google_rating,' +
  'google_review_count,price_range,phone,website,hours,business_status,last_fetched_at'

const { values: args } = parseArgs({
  // `--status` alone means today's slice.
  args: process.argv.slice(2).map((a) => (a === '--status' ? '--status=today' : a)),
  options: {
    match: { type: 'string', default: '0' },
    details: { type: 'string', default: '0' },
    status: { type: 'string' },
    write: { type: 'boolean', default: false },
    'allow-paid': { type: 'boolean', default: false },
  },
})

function count(flag: 'match' | 'details'): number {
  const n = Number(args[flag])
  if (!Number.isInteger(n) || n < 0) throw new Error(`--${flag} must be a whole number`)
  return n
}

loadEnv()
const WRITE = args.write
const sb = supabaseFor(WRITE ? 'write' : 'read')
const google = new PlacesClient(requireEnv('GOOGLE_PLACES_API_KEY'))
const startedAt = new Date()
const undoFile = `tmp/refresh-google-${startedAt.toISOString().replace(/[:.]/g, '-')}.jsonl`

const stats = {
  matched: 0,
  unmatched: 0,
  duplicates: 0,
  refreshed: 0,
  status_checked: 0,
  stale_ids: 0,
  closed: 0,
  rows_changed: 0,
  errors: 0,
}

async function loadRestaurants(): Promise<RestaurantRow[]> {
  const rows: RestaurantRow[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb
      .from('restaurants')
      .select(COLUMNS)
      .eq('flagged_for_removal', false)
      .order('id')
      .range(from, from + 999)
      .returns<RestaurantRow[]>()
    if (error) throw new Error(`loading restaurants: ${error.message}`)
    rows.push(...data)
    if (data.length < 1000) return rows
  }
}

/** Calls already made this billing month, from the runs logged so far. */
async function callsThisMonth(): Promise<Calls> {
  const { data, error } = await sb
    .from('fetch_logs')
    .select('metadata')
    .eq('source', LOG_SOURCE)
    .gte('started_at', billingMonthStart(startedAt).toISOString())
    .limit(1000)
  if (error) throw new Error(`reading fetch_logs: ${error.message}`)
  const used = noCalls()
  for (const { metadata } of data) {
    for (const sku of Object.keys(used) as Sku[]) used[sku] += metadata?.calls?.[sku] ?? 0
  }
  return used
}

/** Save `patch`, first noting the old values so the run can be undone. */
async function save(row: RestaurantRow, patch: RestaurantPatch, refreshed: boolean) {
  const changed = Object.keys(patch) as (keyof RestaurantPatch)[]
  const before = Object.fromEntries(changed.map((c) => [c, row[c]]))
  if (patch.business_status === 'CLOSED_PERMANENTLY') {
    stats.closed++
    console.log(`  closed for good: ${row.name} (${row.city})`)
  }
  if (changed.length) {
    stats.rows_changed++
    if (!WRITE) console.log(`  ${row.name}: ${JSON.stringify(before)} -> ${JSON.stringify(patch)}`)
  }
  // Moves the row to the back of the queue even when nothing changed.
  const update = refreshed ? { ...patch, last_fetched_at: new Date().toISOString() } : patch
  if (WRITE && Object.keys(update).length) {
    if (changed.length) {
      fs.mkdirSync('tmp', { recursive: true })
      fs.appendFileSync(undoFile, JSON.stringify({ id: row.id, name: row.name, before, after: patch }) + '\n')
    }
    const { data, error } = await sb.from('restaurants').update(update).eq('id', row.id).select('id')
    if (error) throw new Error(`saving ${row.name}: ${error.message}`)
    if (!data.length) throw new Error(`saving ${row.name}: no row updated`)
  }
  Object.assign(row, update)
}

/** Run `work` on each row. One bad row is logged and skipped; a bad key stops the run. */
async function each(rows: RestaurantRow[], work: (row: RestaurantRow) => Promise<void>) {
  for (const row of rows) {
    try {
      await work(row)
    } catch (e) {
      if (e instanceof PlacesError && [401, 403].includes(e.status)) throw e
      // Google answers 400 to a bad key as well as to a bad request.
      if (e instanceof PlacesError && /API[_ ]key/i.test(e.message)) throw e
      stats.errors++
      console.error(`  error: ${row.name}: ${e instanceof Error ? e.message : e}`)
    }
  }
}

const oldestFirst = (a: RestaurantRow, b: RestaurantRow) =>
  (a.last_fetched_at ?? '').localeCompare(b.last_fetched_at ?? '')

async function main() {
  const rows = await loadRestaurants()
  const used = await callsThisMonth()
  const open = rows.filter((r) => r.business_status !== 'CLOSED_PERMANENTLY')
  const idOwner = new Map(rows.map((r) => [r.google_place_id, r.id]))

  /** Trim a stage to what is left of the free calls. */
  const withinBudget = (sku: Sku, queue: RestaurantRow[]) => {
    const left = Math.max(0, SKUS[sku].free - used[sku] - google.calls[sku])
    if (args['allow-paid'] || queue.length <= left) return queue
    console.log(`[google] ${sku}: ${queue.length} due, ${left} free calls left this month`)
    return queue.slice(0, left)
  }

  const missingId = open.filter((r) => !isPlaceId(r.google_place_id)).sort(oldestFirst)
  console.log(
    `[google] ${WRITE ? 'WRITE' : 'DRY RUN'}: ${rows.length} restaurants, ${missingId.length} without a usable id`
  )

  async function match(row: RestaurantRow) {
    const place = pickMatch(row, await google.search(row))
    const owner = place && idOwner.get(place.id)
    if (!place) {
      stats.unmatched++
      console.log(`  no match: ${row.name} (${row.city})`)
      return save(row, {}, true)
    }
    if (owner && owner !== row.id) {
      stats.duplicates++
      console.log(`  duplicate: ${row.name} (${row.id}) is the same place as ${owner}`)
      return save(row, {}, true)
    }
    stats.matched++
    idOwner.set(place.id, row.id)
    // Leaves last_fetched_at alone, so its ratings are fetched soon.
    await save(row, buildPatch(row, place), false)
  }

  /** Google retires ids. Look the place up again rather than failing forever. */
  async function rematchIfGone(row: RestaurantRow, e: unknown) {
    if (!(e instanceof PlacesError) || e.status !== 404) throw e
    stats.stale_ids++
    if (withinBudget('search', [row]).length) await match(row)
  }

  await each(withinBudget('search', missingId.slice(0, count('match'))), match)

  const due = open.filter((r) => isPlaceId(r.google_place_id)).sort(oldestFirst)
  const batch = withinBudget('details', due.slice(0, count('details')))
  await each(batch, async (row) => {
    try {
      const place = await google.details(row.google_place_id!)
      const theirs = place.displayName?.text ?? ''
      if (nameOverlap(row.name, theirs) === 0) {
        console.log(`  check the id: "${row.name}" is "${theirs}" on Google (${row.id})`)
      }
      stats.refreshed++
      await save(row, buildPatch(row, place), true)
    } catch (e) {
      await rematchIfGone(row, e)
    }
  })

  if (args.status) {
    const done = new Set(batch.map((r) => r.id))
    const candidates = rows.filter((r) => isPlaceId(r.google_place_id) && !done.has(r.id))
    const slice = args.status === 'all' ? candidates : statusSlice(candidates, startedAt)
    await each(withinBudget('status', slice), async (row) => {
      try {
        const { businessStatus } = await google.status(row.google_place_id!)
        stats.status_checked++
        if (businessStatus && businessStatus !== row.business_status) {
          await save(row, { business_status: businessStatus }, false)
        }
      } catch (e) {
        await rematchIfGone(row, e)
      }
    })
  }

  const calls = google.calls
  const cost = costUsd(used, calls)
  console.log('[google] done', JSON.stringify({ ...stats, calls, cost_usd: Number(cost.toFixed(2)) }))

  const answered = calls.details + calls.status + calls.search
  return stats.errors > 0 && stats.errors > (answered + stats.errors) / 5
    ? `${stats.errors} of ${answered + stats.errors} calls failed`
    : null
}

/** Log the run even when it stopped early: its calls still count. */
async function logRun(problem: string | null) {
  if (!WRITE) return
  const { error } = await sb.from('fetch_logs').insert({
    source: LOG_SOURCE,
    status: problem ? 'error' : 'success',
    error_message: problem,
    metadata: { ...stats, calls: google.calls },
    started_at: startedAt.toISOString(),
    completed_at: new Date().toISOString(),
  })
  if (error) throw new Error(`writing fetch_logs: ${error.message}`)
}

main()
  .catch((e) => (e instanceof Error ? e.message : String(e)))
  .then(async (problem) => {
    if (problem) console.error(`[google] FAILED: ${problem}`)
    await logRun(problem)
    if (problem) process.exitCode = 1
  })
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
