# Walker's Haute Route 2027

Family itinerary site for the Chamonix → Zermatt hike (Aug 24 – Sep 8, 2027).
Next.js 16 (App Router) + TypeScript + Tailwind v4.

Two pages:

| Route | What it is |
| --- | --- |
| `/` | The itinerary: day-by-day list, stays and a Leaflet overview map. |
| `/journey` | A scrolling journey: a sticky Mapbox map follows the step you're reading (flights, buses, the train, each trail day and each night). |

## Develop

```bash
npm install
npm run dev
```

The journey map needs a Mapbox public token in `.env.local` (git-ignored):

```bash
NEXT_PUBLIC_MAPBOX_TOKEN=pk.…
```

The token is URL-restricted in the Mapbox account. Add every origin you use
(each `localhost` port, the deployed domain) or the tiles return 403 and the
map stays blank. Without a token, the page shows a short message instead of the map.

Other useful commands: `npm run lint`, `npx tsc --noEmit`, `npm run build`, `npm run routes`.

## Update the itinerary

Everything lives in `src/data/trip.ts`: stops, dates, daily distance and elevation
(miles and feet), lodging, and booking status. Both pages read from it.

- `STOPS` holds each place's `[lat, lng]`. Hut coordinates are snapped to where the
  GPX day ends, so the trail lines meet the pins.
- A hike day can have a bus before or after the walk:
  `before: { mode: "bus", from: "grimentz" }` (Day 8) and
  `after: { mode: "bus", to: "grimentz" }` (Day 7). The night is placed at the
  bus's destination.
- `stay.kind` (Mountain hut / Chalet / Guesthouse / Hotel) and `stay.meals`
  (Half board / Breakfast / Breakfast available) drive the icon chips on the
  journey page (`src/components/journey/StayInfo.tsx`). Add a case there for a new kind.
- Booking status shows as a pill ("Booked" is green; anything else is pending).

## Real routes (`npm run routes`)

`scripts/build-routes.mjs` fetches geometry once and writes
`src/data/generated/routes.json`, which is committed, so builds and visitors never
call these services. Rerun it after changing stops, road legs or the GPX.

- **Buses** (`ROAD_LEGS`: Geneva → Chamonix, Zinal → Grimentz) are driving routes from
  the public OSRM demo server. A leg in the other direction reuses the same road
  reversed (`leg()` in `src/lib/journey.ts`), which is how Day 8's Grimentz → Zinal bus works.
- **The train** (Zermatt → Zurich) stitches two pinned OpenStreetMap route relations,
  RE41 and IC 8, fetched from the OSM API and cut at Visp and Zürich HB.
- **Trail days** come from `data/gpx/` (here, one AllTrails file with 10 tracks, one
  per day; one file per day also works). For each day the script stores the line, an
  80-point elevation profile, and the high point. The high point is named after the
  nearest OSM pass, peak or hut within 500 m; it uses the OSM height when that is
  within 60 m of the GPX maximum.
- The script prints each day's GPX mileage beside the itinerary's and warns if a track
  starts or ends more than 3 km from its stop. GPX miles run higher than the
  itinerary (about 119 vs 111 in total); the page shows the itinerary numbers and
  uses the GPX only for lines and profiles.
- Overpass and the OSM API are sometimes busy (502s). The script retries; if it
  keeps failing, run it again later. Data © OpenStreetMap contributors (ODbL).

Anything without a generated route is drawn straight (flights are great-circle arcs).

## How the journey page works

Files: `src/app/journey/page.tsx` (server-rendered timeline), `src/lib/journey.ts`
(builds the steps), and `src/components/journey/` (map and scroll logic).

- **Steps.** `src/lib/journey.ts` turns `ITINERARY` into steps of kind flight, arrive,
  bus, train, walk or night. Getting there is simplified on this page: land in
  Geneva, take the bus to Chamonix, and one card covers every night until Day 1. (The
  homepage still lists the booked Servoz and Le Lavancher stays.)
- **Scroll → map.** Each step row has `data-step`. `JourneyScroll` finds the row under
  a reading line (55% down the screen on desktop; just under the map on a phone) and
  pushes `{ active, progress }` into a tiny store, so the map updates without
  re-rendering React. In the gap between rows the step above stays active, so the map
  doesn't jump back to the overview. It also sets the CSS variable `--p` on the current
  row, which fills the elevation profile in step with the map.
- **Scroll room.** Trail days are tall from their own content (stats list and
  profile). Bus, train and flight rows have a minimum height with their text pinned,
  so the map has time to animate. If rows get much shorter, the map will feel rushed.
- **Map** (`JourneyMap.tsx`). Mapbox Standard, `monochrome` theme, on a globe, styled
  like the Lofoten Long Crossing journey map. All lines are drawn up front in dark grey.
  The current segment is a thin orange line; the part you've scrolled through is a thick
  orange line with a dot. Pins are DOM markers; at world zoom only airports show.
- **Interaction.**
  - Plain scrolling always scrolls the page (Mapbox `cooperativeGestures`). Zoom with a
    pinch, ⌘/Ctrl + scroll or the +/− buttons; drag to pan (two fingers on a phone).
  - Once you move the map yourself, the camera stays put for the rest of that step,
    then picks the route back up at the next step. "Back to route" re-frames it at once.
  - Hovering a line shows its name; clicking it jumps the page to the start of that
    segment. An invisible 16 px line layer (`jm-hit`) makes lines easy to hit.
  - Wheel zooms don't report `originalEvent` on `zoomstart`, so the map also listens
    to `wheel` (only with ⌘/Ctrl) to notice you've taken over.
- **Dev helper.** In development the map is on `window.__journeyMap`.

## Notes

- The site is marked `noindex`, but anyone with the link can view it.
- Confirmation numbers, prices and payment details are intentionally not in this repo.
- Units on the journey page are miles and feet only.
- The homepage map (`src/components/RouteMap.tsx`, Leaflet) still draws straight
  lines between stops; it doesn't use `routes.json` yet.
- `AGENTS.md` is written by `next dev`. This Next.js version differs from older
  ones; read `node_modules/next/dist/docs/` before changing framework code.
- If styles stop updating in dev (Turbopack's cache), stop the server and delete `.next/`.
