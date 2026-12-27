# Gastronome

Restaurant ratings, awards and most-mentioned dishes from many sources, in one
profile per restaurant. Live at https://gastronome.vercel.app.

Next.js 16, React 19, Tailwind 4, Supabase.

## Run it

```bash
npm install
cp .env.example .env.local   # fill in the Supabase URL and anon key
npm run dev                  # http://localhost:3000
```

The site runs with just those two settings. The Google keys add the map,
photos and address search.

## Check it

```bash
npm run typecheck && npm run lint && npm test && npm run build
```

CI runs the same four on every pull request.

## Find your way around

- `src/app`: pages and API routes
- `src/lib`: search, scoring and ranking, with tests beside the code
- `scripts`: data refresh, explained in [scripts/README.md](scripts/README.md)
- `supabase/migrations`: database schema
- `LAUNCH_CHECKLIST.md`: settings only the owner can change
- `CLAUDE.md`: rules for AI agents working here
