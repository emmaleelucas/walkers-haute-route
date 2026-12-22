import { readFileSync } from "node:fs";
import path from "node:path";
import type { ExploreData, ExploreDay, LngLat, ProfilePoint, RawPoint } from "@/components/explore/model";
import { HIKE_DAYS, STOPS, TRIP } from "@/data/trip";

// Everything the route explorer, the scroll story and the playback need, built once at build time:
// src/data/trip.ts for every number shown, public/geo/trail.json (npm run geo) for lines and profiles.
// The GPX's distances don't quite match the planned ones, so each day's profile is stretched to the planned distance.

export const trail = JSON.parse(readFileSync(path.join(process.cwd(), "public", "geo", "trail.json"), "utf8")) as { points: RawPoint[] };

const FT = 3.28084;
const MI = 1.609344;
const r1 = (n: number) => Math.round(n * 10) / 10;
const thin = <T,>(arr: T[], every: number) => arr.filter((_, i) => i % every === 0 || i === arr.length - 1);

/** Where a day's track is highest. */
function topOf(pts: RawPoint[]): LngLat {
  let best = pts[0];
  for (const p of pts) if ((p[2] ?? -Infinity) > (best[2] ?? -Infinity)) best = p;
  return [best[0], best[1]];
}

function bboxOf(points: LngLat[]): [LngLat, LngLat] {
  let [w, s, e, n] = [180, 90, -180, -90];
  for (const [x, y] of points) {
    w = Math.min(w, x);
    s = Math.min(s, y);
    e = Math.max(e, x);
    n = Math.max(n, y);
  }
  return [
    [w, s],
    [e, n],
  ];
}

function build(): ExploreData {
  let hikeKm = 0;
  const all: ProfilePoint[] = [];

  const days: ExploreDay[] = HIKE_DAYS.map((d) => {
    const pts = trail.points.filter((p) => p[4] === d.day);
    if (pts.length < 2) throw new Error(`public/geo/trail.json has no line for day ${d.day}; run npm run geo`);
    const km = d.mi * MI;
    const kScale = km / (pts.at(-1)![3] / 1000);
    const start = hikeKm;
    const line = thin(
      pts.map((p) => [p[0], p[1]] as LngLat),
      2,
    );
    const profile = thin(pts, 3).flatMap((p) => (p[2] == null ? [] : [[+(start + (p[3] / 1000) * kScale).toFixed(3), Math.round(p[2]), p[0], p[1]] as ProfilePoint]));
    hikeKm += km;
    all.push(...profile);
    return {
      day: d.day,
      date: d.date,
      from: STOPS[d.from].name,
      to: STOPS[d.to].name,
      color: "",
      distance: { km: r1(km), mi: d.mi },
      ascent: { m: Math.round(d.ascentFt / FT), ft: d.ascentFt },
      descent: { m: Math.round(d.descentFt / FT), ft: d.descentFt },
      high: { ...d.high, m: Math.round(d.high.ft / FT), ll: topOf(pts) },
      span: [+start.toFixed(3), +hikeKm.toFixed(3)],
      night: { ...d.stay, ll: line.at(-1)! },
      alltrails: d.alltrails,
      line,
      profile,
      bounds: bboxOf(line),
    };
  });

  const sum = (f: (d: (typeof HIKE_DAYS)[number]) => number) => HIKE_DAYS.reduce((a, d) => a + f(d), 0);
  const mi = sum((d) => d.mi);
  const down = sum((d) => d.descentFt);

  return {
    title: TRIP.name,
    intro: TRIP.intro,
    startDate: TRIP.startDate,
    endDate: TRIP.endDate,
    from: TRIP.from,
    to: TRIP.to,
    totals: {
      distance: { km: r1(mi * MI), mi: r1(mi) },
      // The rounded figure from TRIP (the days sum to a few feet more), its metres to the nearest 10.
      ascent: { m: Math.round(TRIP.totalAscentFt / FT / 10) * 10, ft: TRIP.totalAscentFt },
      descent: { m: Math.round(down / FT), ft: down },
    },
    days,
    // About 700 points is plenty for the whole-hike chart.
    profile: thin(all, Math.max(1, Math.ceil(all.length / 700))),
    bounds: bboxOf(days.flatMap((d) => d.bounds)),
  };
}

export const exploreData = build();
