/** The filter set behind /discover, and its empty state. */

export type SearchMode = 'all' | 'restaurants' | 'dishes'

export interface SearchFilters {
  mode: SearchMode
  cities: string[]
  neighborhoods: string[]
  cuisines: string[]
  googleMinRating: number
  googleMinReviews: number
  yelpMinRating: number
  yelpMinReviews: number
  /** Michelin star counts to allow: any of 1, 2, 3. Empty = no filter. */
  michelinStars: number[]
  /** True when the user wants Michelin Bib Gourmand restaurants. */
  bibGourmand: boolean
  jamesBeard: 'any' | 'winner' | 'nominee'
  eater38: boolean
}

export const DEFAULT_FILTERS: SearchFilters = {
  mode: 'all',
  cities: [],
  neighborhoods: [],
  cuisines: [],
  googleMinRating: 0,
  googleMinReviews: 0,
  yelpMinRating: 0,
  yelpMinReviews: 0,
  michelinStars: [],
  bibGourmand: false,
  jamesBeard: 'any',
  eater38: false,
}
