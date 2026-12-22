# Walker's Haute Route 2027

The hike from Chamonix to Zermatt, 10 days on foot (Aug 28 – Sep 6, 2027), as a map you can explore.
Next.js 16 (App Router, all pages static) + TypeScript + Tailwind v4 + Mapbox GL JS.

The explorer and the Flyover (Playback on that site) are ported from the Lofoten Long Crossing site's My trip, with an Alpine palette.
It shows the plan only: no photos, notes, Strava links or measured weather (those come after the trip).
Only the trail is here for now: getting to Chamonix and home from Zermatt have been taken out.

| Page | What it is |
|---|---|
| `/explore` | Route explorer: the title and totals, then the 10 days as cards, beside a map (above them on a phone). Pointing at a card lights its day up on the map; opening it (`#day-3`) morphs the card into the day and frames it on the map, with its distance, climb, descent, high point, where you sleep (room, meals, phone, address, website, and its booking status until it's booked). The map offers Mono, Satellite and Topo (kept in the browser), 3D on the last two, full screen, and an elevation profile to scrub; full screen, a stay's marker (or its mark on the profile) opens a card about it. The Flyover opens in place, out of the map. |
| `/explore/flyover` | The same 3D flyover as its own page (`?day=N` starts at a day), on Satellite or Topo, with Lofoten's play card (the day, its numbers, its profile to drag through, the ten days) and the route so far. |

Everything lives under `/explore`, as on the Lofoten site. `/`, the old `/journey`, `/scroll`, `/explore/scroll` (the scroll story, removed as on the Lofoten site) redirect there; `/playback` and `/explore/playback` go to `/explore/flyover` (`next.config.ts`).

## Develop

```bash
npm install
npm run dev
```

The maps need a Mapbox public token in `.env.local` (git-ignored):

```bash
NEXT_PUBLIC_MAPBOX_TOKEN=pk.…
```

The token is URL-restricted in the Mapbox account. Add every origin you use (each `localhost` port, the
deployed domain) or the tiles return 403 and the map stays blank.

Other commands: `npm run lint`, `npx tsc --noEmit`, `npm run build`, `npm run geo`.

## Update the hike

Everything shown comes from `src/data/trip.ts`:

- `TRIP`: name, dates and the intro line.
- `STOPS`: place names for each day's start and end.
- `HIKE_DAYS`: per day, the planned distance (miles), climb and descent (feet), high point, a one-line note,
  the night's stay (`kind` Hut/Hotel, `room`, `meals`, `url`, `phone`, `address`, `status`) and an optional
  `alltrails` link. Any `status` other than "Booked" shows as a pill (and a dot in the day list).

## The trail line (`npm run geo`)

`scripts/build-geo.mjs` reads `data/gpx/` (one file with a track or segment per day, or one file per day)
and writes `public/geo/trail.json`, a point every ~25 m with elevation. It's committed, so builds don't need
to rerun it; rerun it after changing the GPX.

The GPX runs longer than the plan (about 119 vs 111 miles in total). The site shows the planned numbers and
stretches each day's elevation profile to the planned distance; the GPX is used only for lines and shapes.

## Where things live

```
src/app/explore/             the explorer and the Flyover
src/app/layout.tsx           the layout (header with the mi/km switch)
src/data/trip.ts             the hike's numbers and stays
src/lib/explore-data.ts      builds the explorer's data at build time (trip.ts + trail.json)
src/lib/playback-tour-data.ts  builds the 3D playback's data
src/components/explore/      explorer (my-trip.tsx), its map (trip-map.tsx), base maps, elevation chart, GPX download, the Flyover in place
src/components/tour/         the 3D Flyover and its cards (flyover-cards.tsx)
src/components/units/        miles/feet ⇄ km/m (both are rendered; CSS hides one)
```

The explorer's colours are the `--lab-*` tokens in `src/components/explore/explore.css`; the route's one colour is in
`trip-map.tsx` (and the Flyover's in `themes.ts`); Mono's map colours are in `base-maps.ts`. The total climb shown is
`TRIP.totalAscentFt` in `src/data/trip.ts` (rounded; the days add up to 40,666 ft).

## Notes

- The site is marked `noindex`, but anyone with the link can view it.
- Confirmation numbers, prices and payment details are intentionally not in this repo.
- `AGENTS.md` is written by `next dev`. This Next.js version differs from older ones; read
  `node_modules/next/dist/docs/` before changing framework code.
- If styles stop updating in dev (Turbopack's cache), stop the server and delete `.next/`.
