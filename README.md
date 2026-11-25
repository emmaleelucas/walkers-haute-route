# Walker's Haute Route 2027

Family itinerary site for the Chamonix → Zermatt hike (Aug 24 – Sep 8, 2027).
Next.js (App Router) + TypeScript + Tailwind, with a react-leaflet route map.

## Develop

```bash
npm install
npm run dev
```

## Update the itinerary

Everything lives in `src/data/trip.ts`: stops, dates, daily distance and elevation
(in miles and feet; kilometres and metres are computed), and lodging.
Booking status shows as a pill on each stay ("Booked" or anything else renders as pending).

## Notes

- The site is marked `noindex`, but anyone with the link can view it.
- Confirmation numbers, prices and payment details are intentionally not in this repo.
- Map lines are straight segments between stops. To show the real trail, add GPX tracks
  (e.g. from AllTrails) and draw them in `src/components/RouteMap.tsx`.
