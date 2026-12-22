// The 3D playback ("tour") data, as the client sees it. Built on the server by lib/playback-tour-data.ts.

import type { LngLat } from "@/components/explore/model";

/** [lon, lat, km so far, metres climbed so far, metres dropped so far], all within the day. */
export type TourPoint = [number, number, number, number, number];

/** One day's walk. */
export type TourSegment = {
  day: number;
  color: string;
  from: string;
  to: string;
  distance: { km: number; mi: number };
  ascent: { m: number; ft: number };
  descent: { m: number; ft: number };
  line: TourPoint[];
  /** YYYY-MM-DD. */
  date: string;
  /** The day's elevation profile: [km into the day, metres up]. */
  profile: [number, number][];
};

/** Where a night is spent: shown on the map with its name. */
export type TourNight = { night: number; name: string; kind?: string; ll: LngLat };

export type Tour = {
  title: string;
  totals: { distance: { km: number; mi: number }; ascent: { m: number; ft: number } };
  segments: TourSegment[];
  nights: TourNight[];
  bounds: [LngLat, LngLat];
  start: LngLat;
};

/** Where along a day's line a distance falls: the interpolated point, and climb/drop so far. */
export function sampleAt(line: TourPoint[], km: number) {
  const n = line.length;
  if (km <= 0 || n === 1) return { ll: [line[0][0], line[0][1]] as LngLat, up: 0, down: 0, i: 0 };
  if (km >= line[n - 1][2]) {
    const p = line[n - 1];
    return { ll: [p[0], p[1]] as LngLat, up: p[3], down: p[4], i: n - 1 };
  }
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (line[mid][2] <= km) lo = mid;
    else hi = mid;
  }
  const a = line[lo], b = line[hi];
  const t = b[2] > a[2] ? (km - a[2]) / (b[2] - a[2]) : 0;
  return {
    ll: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] as LngLat,
    up: a[3] + (b[3] - a[3]) * t,
    down: a[4] + (b[4] - a[4]) * t,
    i: lo,
  };
}

/** Compass bearing from a to b, degrees. */
export function bearing(a: LngLat, b: LngLat) {
  const toR = Math.PI / 180;
  const y = Math.sin((b[0] - a[0]) * toR) * Math.cos(b[1] * toR);
  const x = Math.cos(a[1] * toR) * Math.sin(b[1] * toR) - Math.sin(a[1] * toR) * Math.cos(b[1] * toR) * Math.cos((b[0] - a[0]) * toR);
  return (Math.atan2(y, x) / toR + 360) % 360;
}

/** How long a day takes to play, in seconds, at a steady pace. */
export function durationOf(s: TourSegment) {
  return Math.min(48, Math.max(8, s.distance.km * 2));
}
