/**
 * Which metro area a restaurant's town belongs to.
 *
 * `restaurants.city` keeps the real place name (Brooklyn, Oakland), which is
 * what cards show. City lists group by metro instead, because people look for
 * "Michelin stars in New York" and not in each borough.
 *
 * Keyed by state as well: there is a Corona and a Woodside in both New York
 * and California. A town missing from here stands on its own.
 */
const TOWNS: Record<string, Record<string, string>> = {
  'New York': {
    NY:
      'Astoria|Bronx|Brooklyn|College Point|Corona|East Elmhurst|Elmhurst|Flushing|Forest Hills|' +
      'Jackson Heights|Jamaica|Long Island City|North Salem|Queens|Richmond Hill|Ridgewood|' +
      'Rockaway Park|Rockville Centre|South Ozone Park|South Richmond Hill|Staten Island|' +
      'Sunnyside|Tarrytown|Whitestone|Woodside',
  },
  'Los Angeles': {
    CA:
      'Alhambra|Altadena|Anaheim|Arcadia|Beverly Hills|Chatsworth|Corona|Culver City|Encino|' +
      'Gardena|Glendale|Hermosa Beach|Hollywood|Huntington Beach|Huntington Park|Inglewood|' +
      'Long Beach|Malibu|Manhattan Beach|Northridge|Pasadena|Playa Del Rey|Pomona|Rosemead|' +
      'San Gabriel|San Pedro|Santa Monica|Sherman Oaks|Studio City|Temple City|Topanga|Torrance|' +
      'Van Nuys|Venice|West Hollywood|Winnetka',
  },
  'San Francisco': {
    CA:
      'Berkeley|Menlo Park|Oakland|Palo Alto|Redwood City|San Anselmo|San Jose|San Mateo|' +
      'Saratoga|Woodside',
  },
  'Napa and Sonoma': {
    CA: 'Calistoga|Healdsburg|Napa|Rutherford|Sebastopol|Sonoma|St Helena|Yountville',
  },
  Miami: {
    FL:
      'Bal Harbour|Coconut Grove|Coral Gables|Doral|Fort Lauderdale|Hialeah|Key Biscayne|' +
      'Miami Beach|Miami Gardens|North Bay Village|North Miami|North Miami Beach|Plantation|' +
      'South Miami|Surfside',
  },
  Chicago: { IL: 'Chicago Heights|Elmwood Park|Lake Forest|Schaumburg' },
  Austin: { TX: 'Cedar Park|Georgetown|Pflugerville|Round Rock|Sunset Valley' },
}

export const METRO_NAMES = Object.keys(TOWNS)

const METRO_BY_TOWN = new Map(
  Object.entries(TOWNS).flatMap(([metro, states]) =>
    Object.entries(states).flatMap(([state, towns]) =>
      towns.split('|').map((town): [string, string] => [`${town}, ${state}`, metro])
    )
  )
)

export function metroOf(place: { city: string; state: string | null }): string {
  return METRO_BY_TOWN.get(`${place.city}, ${place.state}`) ?? place.city
}

/** Every town name that can belong to `metro`, itself included. */
export function townsIn(metro: string): string[] {
  const towns = Object.values(TOWNS[metro] ?? {}).flatMap((names) => names.split('|'))
  return [metro, ...towns]
}
