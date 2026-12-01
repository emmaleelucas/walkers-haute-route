# Walker's Haute Route 2027

The hike from Chamonix to Zermatt, 10 days on foot (Aug 28 – Sep 6, 2027), as a map you can explore.
Next.js 16 (App Router, all pages static) + TypeScript + Tailwind v4 + Mapbox GL JS.

The look and the three views are ported from the Lofoten Long Crossing site, with an Alpine palette.
Only the trail is here for now: getting to Chamonix and home from Zermatt have been taken out.

| Page | What it is |
|---|---|
| `/explore` | Route explorer: the whole hike on a full-screen map with a floating panel of the 10 days. Opening a day fits the map to it and shows its elevation, high point, where you sleep (booking status, room, meals, phone, address, website), its AllTrails link and a GPX download. |
| `/explore/scroll` | The same hike as a story: scroll down the days and nights and the map follows, with a dot moving along the trail. |
| `/explore/playback` | A 3D fly-through on satellite with terrain, day by day, with distance and climb counting up. |

Everything lives under `/explore`, as on the Lofoten site. `/`, the old `/journey`, `/scroll` and `/playback` redirect there (`next.config.ts`).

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
src/app/explore/             the three pages
src/app/layout.tsx           the layout (header with the mi/km switch)
src/data/trip.ts             the hike's numbers and stays
src/lib/explore-data.ts      builds the explorer's data at build time (trip.ts + trail.json)
src/lib/playback-tour-data.ts  builds the 3D playback's data
src/components/explore/      explorer, scroll story, map, elevation chart, GPX download, theme (themes.ts)
src/components/tour/         3D playback
src/components/units/        miles/feet ⇄ km/m (both are rendered; CSS hides one)
```

Colours live in `src/components/explore/themes.ts` (the map and panel) and `src/app/globals.css` (the page).

## Notes

- The site is marked `noindex`, but anyone with the link can view it.
- Confirmation numbers, prices and payment details are intentionally not in this repo.
- `AGENTS.md` is written by `next dev`. This Next.js version differs from older ones; read
  `node_modules/next/dist/docs/` before changing framework code.
- If styles stop updating in dev (Turbopack's cache), stop the server and delete `.next/`.
