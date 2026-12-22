import type { LngLat, RawPoint } from "@/components/explore/model";
import { PLAYBACK_ROUTE_COLOR } from "@/components/explore/themes";
import type { Tour, TourPoint, TourSegment } from "@/components/tour/model";
import { exploreData, trail } from "@/lib/explore-data";

// The 3D playback's data: each day's walk, in order, with a dense line carrying distance, climb and drop so far.
// Those running numbers are scaled so each day ends on exactly the planned numbers in src/data/trip.ts.

/** Flat distance in metres (fine at this scale). */
function metres(a: RawPoint, b: RawPoint) {
  const k = Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180);
  const dx = (b[0] - a[0]) * k * 111_320;
  const dy = (b[1] - a[1]) * 110_540;
  return Math.hypot(dx, dy);
}

function build(): Tour {
  const segments: TourSegment[] = exploreData.days.map((day) => {
    // Every other point (~50 m).
    const all = trail.points.filter((p) => p[4] === day.day);
    const pts = all.filter((_, j) => j % 2 === 0 || j === all.length - 1);

    // Raw running distance, climb and drop (climb ignores wobbles under 4 m; GPS elevation is noisy).
    const raw: [number, number, number][] = [];
    let dist = 0, up = 0, down = 0;
    let ref: number | null = null;
    pts.forEach((p, j) => {
      if (j > 0) dist += metres(pts[j - 1], p);
      if (p[2] != null) {
        if (ref == null) ref = p[2];
        const d = p[2] - ref;
        if (d >= 4) {
          up += d;
          ref = p[2];
        } else if (d <= -4) {
          down -= d;
          ref = p[2];
        }
      }
      raw.push([dist, up, down]);
    });
    const kD = dist > 0 ? day.distance.km / (dist / 1000) : 0;
    const kU = up > 0 ? day.ascent.m / up : 0;
    const kDn = down > 0 ? day.descent.m / down : 0;
    const line: TourPoint[] = pts.map((p, j) => [
      +p[0].toFixed(5),
      +p[1].toFixed(5),
      +((raw[j][0] / 1000) * kD).toFixed(3),
      +(raw[j][1] * kU).toFixed(1),
      +(raw[j][2] * kDn).toFixed(1),
    ]);
    return {
      day: day.day,
      color: PLAYBACK_ROUTE_COLOR,
      from: day.from,
      to: day.to,
      distance: day.distance,
      ascent: day.ascent,
      descent: day.descent,
      line,
      date: day.date,
      profile: day.profile.map((p) => [+(p[0] - day.span[0]).toFixed(3), p[1]] as [number, number]),
    };
  });

  const start = segments[0].line[0];
  // Summed from the days (not the rounded trip totals), so the running total ends on exactly what it shows.
  const sum = (f: (s: TourSegment) => number) => segments.reduce((a, s) => a + f(s), 0);
  return {
    title: exploreData.title,
    totals: {
      distance: { km: sum((s) => s.distance.km), mi: sum((s) => s.distance.mi) },
      // The rounded total the explorer shows (TRIP.totalAscentFt); the running count stops there.
      ascent: exploreData.totals.ascent,
    },
    segments,
    nights: exploreData.days.map((d) => ({ night: d.day, name: d.night.name, kind: d.night.kind, ll: d.night.ll })),
    bounds: exploreData.bounds,
    start: [start[0], start[1]] as LngLat,
  };
}

export const tourData = build();
