/**
 * dishSearch.ts — the one dish search, shared by the autocomplete API route
 * and the /discover results.
 *
 * Rules this module exists to enforce:
 *
 *  1. Filter by city IN the query, never after the row cap. Filtering
 *     afterwards meant a city's dishes only appeared if they also ranked
 *     among the top matches nationwide ("pizza" in New York returned nothing).
 *  2. Rank by total_mentions, not score. `restaurant_top_dishes.score` holds
 *     two incompatible scales (raw counts up to ~450 from the May run, mostly
 *     0–1 values from the June run), so ordering by it floats old rows.
 *  3. Match words, not the literal phrase: any order, singular or plural,
 *     with or without accents.
 *  4. Top up from scraped menus when ranked dishes run short, so a dish that
 *     is on the menu but has no mentions yet is still findable.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Restaurant } from '@/types/database'
import { isDish } from './dishes'
import { listedIn } from './metros'

/* ------------------------------------------------------------------ */
/*  Query → match patterns                                              */
/* ------------------------------------------------------------------ */

const MAX_QUERY_LENGTH = 120
const MAX_TOKENS = 8

/** Words that carry no dish meaning; ignored unless nothing else is left. */
const STOPWORDS = new Set(['a', 'an', 'and', 'at', 'in', 'of', 'on', 'the', 'with'])

/** Letters that appear accented in dish names (French, Spanish, Vietnamese…). */
const ACCENTED: Record<string, string> = {
  a: 'àáâãäåāăạảấầẩẫậắằẳẵặ',
  c: 'çćč',
  e: 'èéêëēẹẻẽếềểễệ',
  i: 'ìíîïīıịỉĩ',
  n: 'ñń',
  o: 'òóôõöōøọỏốồổỗộơớờởỡợ',
  s: 'śšş',
  u: 'ùúûüūụủũưứừửữự',
  y: 'ýÿỳỵỷỹ',
}

function foldAccents(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ø/gi, 'o')
    .replace(/ı/g, 'i')
    .toLowerCase()
}

/** Split a query into searchable words. Output is always [a-z0-9]+. */
export function dishTokens(query: string): string[] {
  const words = foldAccents(query.slice(0, MAX_QUERY_LENGTH))
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
  const meaningful = words.filter((w) => w.length > 1 && !STOPWORDS.has(w))
  return Array.from(new Set(meaningful.length > 0 ? meaningful : words)).slice(0, MAX_TOKENS)
}

/**
 * Reduce a word to a stem that is a substring of both its singular and plural.
 * Returned as [stem, endings] where endings, when present, is an alternation.
 */
function stem(word: string): [string, string] {
  // "fries" would stem to "frie" and match every "fried …" dish.
  if (word === 'fries') return [word, '']
  if (word.length > 5 && word.endsWith('ies')) return [word.slice(0, -3), '(y|ie)']
  if (word.length > 4 && /[^aeiou]y$/.test(word)) return [word.slice(0, -1), '(y|ie)']
  if (word.length > 4 && /(ch|sh|x|ss|o)es$/.test(word)) return [word.slice(0, -2), '']
  if (word.length > 3 && /[^su]s$/.test(word)) return [word.slice(0, -1), '']
  return [word, '']
}

function accentInsensitive(text: string): string {
  return Array.from(text, (ch) => (ACCENTED[ch] ? `[${ch}${ACCENTED[ch]}]` : ch)).join('')
}

/** Short words match only at a word start, so "pho" does not hit "typhoon". */
const isShort = (token: string) => token.length <= 3

/**
 * One Postgres regex per word; a dish must match all of them. A longer word may
 * also end another one, so "burger" finds "cheeseburger". It may not sit in the
 * middle, or "tacos" would find "patacones".
 */
export function dishPatterns(tokens: string[]): string[] {
  return tokens.map((token) => {
    const [base, endings] = stem(token)
    const word = `${accentInsensitive(base)}${endings}`
    return isShort(token) ? `\\m${word}` : `(\\m${word}|${word}(s|es)?\\M)`
  })
}

/** Do all short query words appear as whole words? ("pho" vs "Photo Booth") */
function hasShortWordsWhole(name: string, tokens: string[]): boolean {
  const words = new Set(foldAccents(name).split(/[^a-z0-9]+/))
  return tokens.filter(isShort).every((t) => words.has(t) || words.has(`${t}s`))
}

/* ------------------------------------------------------------------ */
/*  Ranking                                                             */
/* ------------------------------------------------------------------ */

export type DishRestaurant = Pick<
  Restaurant,
  | 'id'
  | 'name'
  | 'city'
  | 'neighborhood'
  | 'cuisine'
  | 'price_range'
  | 'social_score'
  | 'google_rating'
  | 'google_review_count'
  | 'yelp_rating'
  | 'yelp_review_count'
  | 'michelin_stars'
  | 'michelin_designation'
  | 'james_beard_winner'
  | 'eater_38'
>

export interface DishHit {
  dish_name: string
  /** Cross-source mention total; 0 for dishes known only from a menu. */
  mention_count: number
  /** restaurant_top_dishes tier; null for dishes known only from a menu. */
  tier: string | null
  /** True when the dish comes from the ranked top-dishes table. */
  isTopDish: boolean
  restaurant: DishRestaurant
}

/**
 * Keep each restaurant's first hit. Rows must arrive strongest first. When a
 * short word matched somewhere as a whole word, partial matches are dropped.
 */
export function pickDishes(rows: DishHit[], tokens: string[], limit: number): DishHit[] {
  const whole = rows.filter((r) => hasShortWordsWhole(r.dish_name, tokens))
  const seen = new Set<string>()
  const out: DishHit[] = []
  for (const row of whole.length > 0 ? whole : rows) {
    if (seen.has(row.restaurant.id)) continue
    seen.add(row.restaurant.id)
    out.push(row)
    if (out.length === limit) break
  }
  return out
}

/* ------------------------------------------------------------------ */
/*  Search                                                              */
/* ------------------------------------------------------------------ */

/** Matches read per source before collapsing to one dish per restaurant. */
const FETCH_LIMIT = 300
/** Longer "names" are scraped menu paragraphs, not dishes. */
const MAX_MENU_NAME_LENGTH = 100

/** Rows guessed from review text, not read off a menu, and often wrong: they
 *  put General Tso's Chicken at Atomix, a Korean tasting-menu restaurant. */
const GUESSED_MENU_SOURCE = 'review-derived'

const RESTAURANT_COLUMNS =
  'id, name, city, neighborhood, cuisine, price_range, social_score, google_rating, google_review_count, ' +
  'yelp_rating, yelp_review_count, michelin_stars, michelin_designation, ' +
  'james_beard_winner, eater_38'

export interface DishSearchOptions {
  query: string
  /** Metro areas, by name. Empty means everywhere. */
  cities?: string[]
  limit: number
  /** Extra restaurant predicate, applied before the limit. */
  accept?: (restaurant: DishRestaurant) => boolean
}

export async function searchDishes(
  supabase: SupabaseClient<Database>,
  { query, cities = [], limit, accept = () => true }: DishSearchOptions
): Promise<DishHit[]> {
  const tokens = dishTokens(query)
  if (tokens.length === 0) return []
  const patterns = dishPatterns(tokens)

  let ranked = supabase
    .from('restaurant_top_dishes')
    .select(`display_name, tier, total_mentions, restaurant:restaurants!inner(${RESTAURANT_COLUMNS})`)
    .order('total_mentions', { ascending: false, nullsFirst: false })
    .order('rank', { ascending: true })
    .limit(FETCH_LIMIT)
  for (const p of patterns) ranked = ranked.filter('display_name', 'imatch', p)
  ranked = listedIn(ranked, cities, 'restaurant')

  const { data: rankedRows, error: rankedError } = await ranked
  if (rankedError) throw new Error(`dish search failed: ${rankedError.message}`)

  const hits: DishHit[] = (
    rankedRows as unknown as Array<{
      display_name: string
      tier: string | null
      total_mentions: number | null
      restaurant: DishRestaurant
    }>
  )
    .filter((r) => accept(r.restaurant) && isDish(r.display_name))
    .map((r) => ({
      dish_name: r.display_name,
      mention_count: r.total_mentions ?? 0,
      tier: r.tier,
      isTopDish: true,
      restaurant: r.restaurant,
    }))

  const best = pickDishes(hits, tokens, limit)
  if (best.length >= limit) return best

  let menu = supabase
    .from('restaurant_menu_items')
    .select(`item_name, restaurant:restaurants!inner(${RESTAURANT_COLUMNS})`)
    .neq('source', GUESSED_MENU_SOURCE)
    .order('restaurant(google_review_count)', { ascending: false, nullsFirst: false })
    .limit(FETCH_LIMIT)
  for (const p of patterns) menu = menu.filter('item_name', 'imatch', p)
  menu = listedIn(menu, cities, 'restaurant')

  const { data: menuRows, error: menuError } = await menu
  if (menuError) {
    // Ranked hits are still a valid answer; the menu pass only adds to them.
    console.error('dish search: menu lookup failed:', menuError.message)
    return best
  }

  const menuHits: DishHit[] = (
    menuRows as unknown as Array<{ item_name: string; restaurant: DishRestaurant }>
  )
    .filter((r) => r.item_name.length <= MAX_MENU_NAME_LENGTH && accept(r.restaurant))
    .map((r) => ({
      dish_name: r.item_name,
      mention_count: 0,
      tier: null,
      isTopDish: false,
      restaurant: r.restaurant,
    }))

  return pickDishes([...best, ...menuHits], tokens, limit)
}
