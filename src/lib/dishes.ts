/**
 * The dishes a restaurant is known for, as drawn in its skyline.
 *
 * `restaurant_top_dishes` comes from the phrases Google reviewers repeat, so it
 * also holds things nobody can order: "gracious staff", "sunset views",
 * "Michelin three stars". It also keeps whole menu lines as names.
 */

export interface DishCount {
  name: string
  mentions: number
}

export interface DishRow {
  display_name: string
  total_mentions: number | null
}

/** Phrases that end like this describe the visit, not a plate. */
const ENDS_LIKE_A_VISIT = new RegExp(
  '\\b(' +
    'food|foods|staff|atmosphere|ambian?ce|ambience|experience|decor|music|views?|vibes?|menu|' +
    'service|seating|presentation|interaction|portions?|courses?|restaurant|recommendation|' +
    'recognition|gourmand|stars?|celebration|lines?|wait|times?|prices?|reservations?|waiter|' +
    'waitress|server|bartender|list|parking|patio|hall|truck|park|bar|hour|options?|selection|' +
    'tables?|areas?|location|spot|place|again|chef|room|crowd|quality|value|drinks?|cocktails?|' +
    'wines?|beers?|meals?|lunch|dinner|brunch|breakfast|desserts?|appetizers?|entrees?|specials?' +
    ')$',
  'i'
)
/** Real dishes that the rule above would throw out. */
const STILL_A_DISH = /\b(caviar service|(chocolate|candy|granola|lemon|pistachio|coconut) bar)$/i
const NEVER_A_DISH = /\bmichelin\b|^watching\b|^farm to table$|^chef \w+( \w+)?$|^dine\b/i

/** The part of a menu line people would say out loud. */
export function shortDishName(name: string): string {
  const base = name.replace(/\s*\([^)]*\)/g, '').trim() || name.trim()
  const [first] = base.split(/,| — | – | \/ /)
  const [beforeWith] = first.split(/ with | w\/ /i)
  const short = beforeWith.trim().split(/\s+/).length > 1 ? beforeWith : first
  return short.replace(/\s+/g, ' ').trim()
}

export function isDish(name: string): boolean {
  const short = shortDishName(name)
  if (short.length < 3 || NEVER_A_DISH.test(short)) return false
  return !ENDS_LIKE_A_VISIT.test(short) || STILL_A_DISH.test(short)
}

/** Same words in any order, plural or not. */
const sameDishKey = (name: string) =>
  name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((w) => w.replace(/(?<=\w{3})s$/, ''))
    .sort()
    .join(' ')

/** Most mentioned first, without noise, repeats or one-off mentions. */
export function rankDishes(rows: DishRow[], limit: number): DishCount[] {
  const seen = new Set<string>()
  return rows
    .map((r) => ({ name: r.display_name, mentions: r.total_mentions ?? 0 }))
    .filter((d) => d.mentions >= 2 && isDish(d.name))
    .sort((a, b) => b.mentions - a.mentions)
    .map((d) => ({ ...d, name: shortDishName(d.name) }))
    .filter((d) => {
      const key = sameDishKey(d.name)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, limit)
}

/** "Order the Carrot Cake", without doubling the article of "The Casa". */
export function orderLine(dish: string): string {
  const name = dish.replace(/["“”]/g, '')
  return /^the /i.test(name) ? `Order ${name}` : `Order the ${name}`
}
