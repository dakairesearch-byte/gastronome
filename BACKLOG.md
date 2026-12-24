# Backlog

> Size limit: Suggestions section capped at 50 most recent. Drop older.

## Now (active this cycle — exactly 3 items)

- [ ] [steward] Run the first Google refresh — needs a new server key and three repository secrets. Steps in `scripts/README.md`. Acceptance: the 20-restaurant dry run looks right, then one manual run of the nightly workflow passes.
- [ ] [steward] Rescrape menus for restaurants without a real one — about 1,600 have a website and no menu read from it. Over 100 restaurants, so ASK first. Acceptance: `rescrapeMenusPriority.mjs --run --shardCount=5` completes.
- [ ] [steward] Write scrapers for Michelin, James Beard and Eater 38 — the old input files are gone, so awards cannot be refreshed. ASK first (awards rescrape). Acceptance: each writes to its history table from the official source.

## Next (queued — exactly 7 items, one per non-reviewer lane)

- [ ] [schema] Audit that migration `20260415140000_drop_legacy_ranking_rpcs.sql` is consistent with the codebase — confirm no `.rpc('get_placed_restaurants' | 'get_trending_restaurants' | …)` call site survives in `src/`. Read-only audit, no DDL. Acceptance: a findings note in STATE.md listing zero remaining call sites, or a steward Suggestion if any are found. (Source: `supabase/migrations/20260415140000_drop_legacy_ranking_rpcs.sql`.)
- [ ] [api] Add Vitest coverage for `src/app/api/restaurants/search/route.ts` — route has zero tests today and handles four failure branches (empty query, DB error, Google error, merge). Acceptance: tests cover empty-query, DB-only success, DB+Google merge, and DB-error branches. (Source: `src/app/api/restaurants/search/route.ts:1`.)
- [ ] [ranking] Audit current weights and document signals — write `design/proposals/ranking-audit-<date>.md` cataloguing every input signal (`videos`, `reviews`, `photos` from `src/lib/ranking/weights.ts:12`; `google_rating`, `yelp_rating`, `tiktok_eng`, `ig_eng` from `src/lib/ranking/consensusPicks.ts:179`), the weight values today, what table feeds each signal, and where rollups happen. No formula or weight changes. Required before any tuning question can be answered safely. (Source: `src/lib/ranking/weights.ts:12`, `src/lib/ranking/consensusPicks.ts:179`.)
- [ ] [perf] Bundle-size audit — run `next build` (after the cities Now fix lands so the audit reflects current shape) and inspect the route-by-route output for any first-load JS >250KB or any single chunk >500KB. Top 3 offenders → findings note in BACKLOG Suggestions with file:line of the offending dynamic import or wide dependency. Read-only. (Source: `package.json` `build` script + `next.config.ts`.)
- [ ] [builder] Backfill Vitest coverage for `src/lib/ranking/consensusPicks.ts` — only `src/lib/ranking/trending.test.ts` exists today; consensusPicks (wired into homepage + explore) has none. Pure test addition, no behavior change. Acceptance: tests cover the four-signal scoring at line 179, the platform-floor disqualifier at line 174, and the log-normalization at lines 164-167. (Source: `src/lib/ranking/consensusPicks.ts:170`.)
- [ ] [design] Critique the cities index page (`src/app/cities/page.tsx:157-289`) — write `design/proposals/cities-index-critique-<date>.md` covering visual hierarchy, a11y of the stat-pill cluster (color-only differentiation between Michelin / JBF / Eater), and scannability on mobile. Proposal only; any actual layout change requires an answered question. (Source: `src/app/cities/page.tsx:157`.)
- [ ] [hunter] Verify every column referenced anywhere under `src/` and `scripts/` is present in `src/types/database.ts` — the JBF column landmine showed drops can outlive their references for weeks. Use the type file as source of truth (per CLAUDE.md) and append a Suggestion per stale column found. Read-only, findings-only. (Source: `src/types/database.ts` cross-checked against `from('restaurants').select | .eq | .update` call sites.)

## Later (icebox — exactly 3 items)

- [ ] [steward] Schedule `scrapeChips.ts` — new dish mentions need a paid Apify account; the last one was cancelled.
- [ ] [steward] Recompute `social_score` nightly — see LAUNCH_CHECKLIST item 8.
- [ ] [design] Update the script table and the "inline secrets" landmine in `CLAUDE.md` — both describe scripts that no longer exist. Needs the owner, since agents may not edit that file.

## In review
(items moved here when PRs are open)

## Suggestions (raw ideas, agents append here; cap 50)

- [hunter] **P2** `src/components/OnboardingFlow.tsx:232-239` — verified: error propagation is correct. The outer try/catch at :249 handles thrown rejections and the :241 check handles Supabase-returned errors. No fix needed.
- [builder] `requireAdminUser` in `src/lib/auth/admin.ts` is already a shared reusable function imported by both admin routes. No middleware conversion needed for 2 routes.

---

### Resolved suggestions (cycle 2)

- ~~[hunter] P1 Untyped createClient in insertFromAccoladesStaging.ts~~ → Fixed: added `<Database>` generic.
- ~~[hunter] P1 Untyped createClient in fetchMenuImages.ts~~ → Fixed: added `<Database>` generic, dropped cast.
- ~~[hunter] P2 Stale types for accolades_staging/accolades_matches/_norm_name~~ → Fixed: added manual type definitions to database.ts.
- ~~[hunter] P2 fetchMenuImages per-row catch~~ → Fixed: added try/catch around fetchFor loop.
- ~~[steward] Menu scraper consolidation~~ → Fixed: archived 8 superseded files to scripts/archived/.
- ~~[ranking] Hardcoded consensus weights~~ → Fixed: moved to CONSENSUS_WEIGHTS in weights.ts.
