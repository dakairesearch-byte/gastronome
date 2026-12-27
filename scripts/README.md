# Data scripts

Run any of them with `npx tsx scripts/<name>`. Settings come from the
environment or `.env.local`; `.env.example` lists them. Everything that writes
is a dry run until you add `--write`, except the menu and social scripts, which
save as they go.

## What keeps the data fresh

| Data | How | Cost |
|---|---|---|
| Open or closed | Nightly job, whole catalog every month | Free |
| Ratings, review counts, hours, phone, website, price | Nightly job, 30 a night, whole catalog in under four months | Free |
| The same, all at once | `refreshGoogle.ts --details=4000 --allow-paid --write` | About $47 |
| Restaurants with no Google id | Nightly job, 60 a night until none are left | Free |
| Dish ranking | Nightly job, Sundays, from stored mentions | Free |
| Menus | `rescrapeMenusPriority.mjs`, then `runMenusV101Sharded.sh` | Free, about 40 minutes with 5 shards |
| Missing video dates | `backfillVideoDates.sql`, after adding videos | Free, seconds |
| New dish mentions | `scrapeChips.ts` | Paid Apify account |
| Michelin, James Beard, Eater, Infatuation, Yelp | No scraper exists | |

Prices are Google's as of December 2026. `refreshGoogle.ts` counts the calls it
has made this month and stops at the free limit unless you pass `--allow-paid`.
Calls made by the website or a dry run are not in that count.

## First run

1. Add the repository secrets `NEXT_PUBLIC_SUPABASE_URL`,
   `SUPABASE_SERVICE_ROLE_KEY` and `GOOGLE_PLACES_API_KEY`.
2. Try 20 restaurants without saving: `npx tsx scripts/refreshGoogle.ts --match=10 --details=10`.
3. Enable "Nightly Data Refresh" on the GitHub Actions tab and run it once by hand.

The Google key must be a server key: one restricted to websites is refused.

## Undoing a refresh

`refreshGoogle.ts` writes the old values of every row it changes to
`tmp/refresh-google-<time>.jsonl`. For the nightly job, download the
`replaced-values` file from the run's page; GitHub keeps it for 30 days.

## The rest

- `healthCheck.ts` fails if the Google refresh has not succeeded in 36 hours.
- `computeCommunityStats.ts`, `reviewerCredibility.ts`, `brigadeDetector.ts`: nightly review scoring and abuse checks.
- `weeklyMoversDigest.ts`: weekly email digest; not scheduled yet.
- `scrapeMenusV101.ts`: the menu scraper behind the sharded runner. It replaces a restaurant's stored menu.
- `fetchMenuImages.ts`, `insertVisionMenu.ts`: menus that exist only as images.
- `scrapeTiktokEngagement.mjs`, `scrapeIgLikes.mjs`: likes and views for videos already stored.
- `recacheTiktokThumbs.mjs`, `cacheInstagramThumbs.mjs`: copy video thumbnails to storage before their links expire.
- `lib/`: shared code. `lib/places.ts` holds the matching rules and has tests.
