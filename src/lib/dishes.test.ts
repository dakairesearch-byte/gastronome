import { describe, expect, it } from 'vitest'
import { isDish, orderLine, rankDishes, shortDishName } from './dishes'

describe('isDish', () => {
  it('drops phrases about the visit', () => {
    for (const phrase of [
      'Gracious Staff', 'Sunset Views', 'Michelin Three Stars', 'Vegan Food', 'Tasting Menu',
      'Back To America Again', 'Selection', 'Live Cuban Music', 'Prix Fixe Menu', 'Long Lines',
      'Chef Yoshi', 'Sushi Bar', 'Generous Portions', 'Watching The Chef', 'Omakase Course',
    ]) {
      expect(isDish(phrase), phrase).toBe(false)
    }
  })

  it('keeps dishes, including ones that look like those phrases', () => {
    for (const dish of [
      'Spicy Rigatoni Vodka', 'Caviar Service', 'The Chocolate Bar', 'Uni', 'Pho',
      "Chef Katsuya's Spicy Tuna Crispy Rice", 'Tiramisu (prepared table-side)',
      'Omakase (11-course)', 'Cheesesteak (happy hour)', 'Fish of the Day: Branzino',
    ]) {
      expect(isDish(dish), dish).toBe(true)
    }
  })
})

describe('shortDishName', () => {
  it('cuts a menu line down to what people call it', () => {
    expect(shortDishName('Tie Dye Pizza (Vodka, Pesto & Tomato, Thin Crust)')).toBe('Tie Dye Pizza')
    expect(shortDishName('Deep Dish Pan Pizza with Caramelized Crust (14" Large)')).toBe('Deep Dish Pan Pizza')
    expect(shortDishName('Pierogi / Varenyky (Choice of Filling)')).toBe('Pierogi')
    expect(shortDishName('Gotham Smash, grilled onions, American cheese')).toBe('Gotham Smash')
  })

  it('keeps the whole name when the short one would say too little', () => {
    expect(shortDishName('Chicken with Broccoli')).toBe('Chicken with Broccoli')
    expect(shortDishName('(Off Menu)')).toBe('(Off Menu)')
  })
})

describe('rankDishes', () => {
  const row = (display_name: string, total_mentions: number | null) => ({ display_name, total_mentions })

  it('orders by mentions and removes noise, repeats and one-offs', () => {
    expect(
      rankDishes(
        [
          row('Croissants', 20),
          row('Pastrami Sandwich', 90),
          row('Friendly Staff', 400),
          row('Croissant', 9),
          row('Matzo Ball Soup', 1),
          row('Pickles', null),
        ],
        5
      )
    ).toEqual([
      { name: 'Pastrami Sandwich', mentions: 90 },
      { name: 'Croissants', mentions: 20 },
    ])
  })

  it('stops at the limit', () => {
    expect(rankDishes([row('Ramen', 3), row('Gyoza', 5), row('Udon', 4)], 2).map((d) => d.name)).toEqual(['Gyoza', 'Udon'])
  })
})

describe('orderLine', () => {
  it('uses one article', () => {
    expect(orderLine('Carrot Cake')).toBe('Order the Carrot Cake')
    expect(orderLine('"The Casa" sandwich')).toBe('Order The Casa sandwich')
  })
})
