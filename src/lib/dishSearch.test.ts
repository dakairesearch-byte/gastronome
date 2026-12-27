import { describe, expect, it } from 'vitest'
import { dishPatterns, dishTokens, pickDishes, searchDishes, type DishHit } from './dishSearch'
import { containsAny, ilikeAny } from './postgrest'

/** Same semantics as Postgres `~*`, close enough for these patterns. */
function matches(query: string, dish: string): boolean {
  return dishPatterns(dishTokens(query)).every((p) =>
    new RegExp(
      p.replace(/\\m/g, '(?<![\\p{L}\\p{N}_])').replace(/\\M/g, '(?![\\p{L}\\p{N}_])'),
      'iu'
    ).test(dish)
  )
}

describe('dish matching', () => {
  it.each([
    ['tacos', 'Birria Taco'],
    ['taco', 'Al Pastor Tacos'],
    ['burgers', 'Double Cheeseburger'],
    ['sandwiches', 'Fried Chicken Sandwich'],
    ['pastries', 'Guava Pastry'],
    ['pastry', 'Assorted Pastries'],
    ['curry', 'House Curries'],
    ['cookies', 'Chocolate Chip Cookie'],
    ['tomatoes', 'Heirloom Tomato Salad'],
    ['fries', 'Truffle Fries'],
    ['jalapeno', 'Yellowtail Jalapeño'],
    ['jalapeño', 'Jalapeno Poppers'],
    ['creme brulee', 'Crème Brûlée'],
    ['pho', 'Phở Bò'],
    ['PHO', 'Rare Beef Pho'],
    ['spicy rigatoni', 'Spicy Vodka Rigatoni'],
    ['rigatoni spicy', 'Spicy Rigatoni'],
    ['mac & cheese', 'Lobster Mac and Cheese'],
    ['cacio e pepe', 'Tonnarelli Cacio & Pepe'],
    ["general tso's chicken", 'General Tso Chicken'],
    ["po'boy", 'Shrimp Po-Boy'],
    ['swiss', 'Mushroom Swiss Burger'],
    ['couscous', 'Lamb Couscous'],
    ['berry', 'Strawberries and Cream'],
    ['cheese', 'Cheesecake'],
  ])('%s finds %s', (query, dish) => {
    expect(matches(query, dish)).toBe(true)
  })

  it.each([
    ['pho', 'Typhoon Shelter Crab'],
    ['fries', 'Fried Chicken'],
    ['spicy rigatoni', 'Spicy Tuna Roll'],
    ['ramen', 'Pad Thai'],
    ['tacos', 'Patacones'],
  ])('%s does not find %s', (query, dish) => {
    expect(matches(query, dish)).toBe(false)
  })

  it('never lets user input through as regex or filter syntax', () => {
    expect(dishTokens('piz.*(za|") , \\m[a-z]')).toEqual(['piz', 'za'])
    expect(dishTokens('%%% ,()')).toEqual([])
  })

  it('keeps stopwords only when nothing else was typed', () => {
    expect(dishTokens('the best of pizza')).toEqual(['best', 'pizza'])
    expect(dishTokens('the')).toEqual(['the'])
  })
})

function hit(id: string, dish_name: string, mention_count = 1): DishHit {
  return {
    dish_name,
    mention_count,
    tier: null,
    isTopDish: true,
    restaurant: { id, name: id } as DishHit['restaurant'],
  }
}

describe('pickDishes', () => {
  it('keeps the strongest dish per restaurant, up to the limit', () => {
    const rows = [hit('a', 'Tie Dye Pizza'), hit('a', 'Thin Crust Pizza'), hit('b', 'Pizza'), hit('c', 'Pizza')]
    expect(pickDishes(rows, ['pizza'], 2).map((d) => d.dish_name)).toEqual(['Tie Dye Pizza', 'Pizza'])
  })

  it('drops partial hits on short words once a whole-word hit exists', () => {
    const rows = [hit('a', 'Photo Booth'), hit('b', 'Beef Pho')]
    expect(pickDishes(rows, ['pho'], 5).map((d) => d.dish_name)).toEqual(['Beef Pho'])
    // Mid-typing ("piz"), nothing matches as a whole word, so keep prefixes.
    expect(pickDishes([hit('a', 'Pizza')], ['piz'], 5)).toHaveLength(1)
  })
})

/** Records the filters each query received and replies with canned rows. */
function fakeClient(rows: Record<string, unknown[]>) {
  const calls: Array<{ table: string; method: string; args: unknown[] }> = []
  const client = {
    from(table: string) {
      const builder: Record<string, unknown> = {
        then: (resolve: (v: unknown) => void) => resolve({ data: rows[table] ?? [], error: null }),
      }
      for (const method of ['select', 'eq', 'neq', 'order', 'limit', 'filter', 'in']) {
        builder[method] = (...args: unknown[]) => {
          calls.push({ table, method, args })
          return builder
        }
      }
      return builder
    },
  }
  return { client: client as unknown as Parameters<typeof searchDishes>[0], calls }
}

describe('searchDishes', () => {
  const restaurant = (id: string) => ({ id, name: id, city: 'New York' })

  it('applies the city in the query, not after the row cap', async () => {
    const { client, calls } = fakeClient({})
    await searchDishes(client, { query: 'pizza', cities: ['New York'], limit: 5 })
    for (const table of ['restaurant_top_dishes', 'restaurant_menu_items']) {
      expect(calls).toContainEqual({
        table,
        method: 'in',
        args: ['restaurant.city', expect.arrayContaining(['New York', 'Brooklyn'])],
      })
    }
  })

  it('ranks by mentions, never by the mixed-scale score column', async () => {
    const { client, calls } = fakeClient({})
    await searchDishes(client, { query: 'pizza', limit: 5 })
    const orders = calls
      .filter((c) => c.table === 'restaurant_top_dishes' && c.method === 'order')
      .map((c) => c.args[0])
    expect(orders[0]).toBe('total_mentions')
    expect(orders).not.toContain('score')
  })

  it('tops up from menus without repeating a restaurant', async () => {
    const { client } = fakeClient({
      restaurant_top_dishes: [
        { display_name: 'Pizza', tier: 'menu_anchored', total_mentions: 9, restaurant: restaurant('a') },
      ],
      restaurant_menu_items: [
        { item_name: 'Pizza Bianca', restaurant: restaurant('a') },
        { item_name: 'Clam Pizza', restaurant: restaurant('b') },
        { item_name: `Pizza ${'x'.repeat(120)}`, restaurant: restaurant('c') },
      ],
    })
    const hits = await searchDishes(client, { query: 'pizza', limit: 5 })
    expect(hits.map((h) => [h.restaurant.id, h.dish_name, h.isTopDish])).toEqual([
      ['a', 'Pizza', true],
      ['b', 'Clam Pizza', false],
    ])
  })

  it('ignores menu rows that were guessed from review text', async () => {
    const { client, calls } = fakeClient({})
    await searchDishes(client, { query: 'pizza', limit: 5 })
    expect(calls).toContainEqual({
      table: 'restaurant_menu_items',
      method: 'neq',
      args: ['source', 'review-derived'],
    })
  })

  it('skips the menu lookup when ranked dishes already fill the page', async () => {
    const { client, calls } = fakeClient({
      restaurant_top_dishes: [
        { display_name: 'Pizza', tier: null, total_mentions: 9, restaurant: restaurant('a') },
      ],
    })
    await searchDishes(client, { query: 'pizza', limit: 1 })
    expect(calls.some((c) => c.table === 'restaurant_menu_items')).toBe(false)
  })
})

describe('postgrest filter helpers', () => {
  it('quotes values so commas and parentheses stay literal', () => {
    expect(ilikeAny('city', ['New York', 'Austin'])).toBe('city.ilike."New York",city.ilike."Austin"')
    expect(containsAny(['name'], `Joe's Pizza, NYC (Carmine)`)).toBe(
      `name.ilike."%Joe's Pizza, NYC (Carmine)%"`
    )
  })

  it('strips characters that could widen or escape the filter', () => {
    expect(containsAny(['name'], 'a%_*\\"b')).toBe('name.ilike."%ab%"')
  })
})
