// The trail's geometry for the map, the scroll story, the 3D playback and the GPX downloads. Run: npm run geo
//
// Reads data/gpx/ and writes public/geo/trail.json: every point of the hike, thinned to one every ~25 m,
// as [lon, lat, elevation m, metres along that day, day]. The file is committed, so builds don't need the GPX.
//
// The GPX can be one file with a track (or track segment) per day, in day order, or one file per day
// (taken in name order: day-01.gpx, day-02.gpx, …). Either way there must be one per trail day in src/data/trip.ts.

import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";

const GPX_DIR = "data/gpx";
const OUT = "public/geo/trail.json";
const SPACING_M = 25;

const R = 6371008.8;
const rad = (d) => (d * Math.PI) / 180;
function metres(a, b) {
  const dLat = rad(b[1] - a[1]);
  const dLng = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** [lon, lat, elevation or null] for every trkpt in a piece of GPX. */
const pts = (xml) =>
  [...xml.matchAll(/<trkpt\b([^>]*?)(?:\/>|>([\s\S]*?)<\/trkpt>)/g)].map((m) => {
    const lat = +m[1].match(/lat="([-\d.]+)"/)[1];
    const lon = +m[1].match(/lon="([-\d.]+)"/)[1];
    const ele = m[2]?.match(/<ele>([-\d.]+)<\/ele>/)?.[1];
    return [lon, lat, ele == null ? null : +ele];
  });

function readDays() {
  const files = readdirSync(GPX_DIR)
    .filter((f) => f.toLowerCase().endsWith(".gpx"))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const days = [];
  for (const f of files) {
    const xml = readFileSync(path.join(GPX_DIR, f), "utf8");
    const tracks = [...xml.matchAll(/<trk\b[\s\S]*?<\/trk>/g)].map((m) => m[0]);
    if (files.length > 1) days.push(pts(xml));
    else if (tracks.length > 1) tracks.forEach((t) => days.push(pts(t)));
    else for (const m of xml.matchAll(/<trkseg\b[\s\S]*?<\/trkseg>/g)) days.push(pts(m[0]));
  }
  return days.filter((d) => d.length > 1);
}

const tripDays = [...readFileSync("src/data/trip.ts", "utf8").matchAll(/\{ id: "d\d+", day: (\d+),/g)].map((m) => +m[1]);
const days = readDays();
if (days.length !== tripDays.length) {
  throw new Error(`Found ${days.length} GPX tracks in ${GPX_DIR} but src/data/trip.ts has ${tripDays.length} trail days`);
}

const points = [];
for (const [i, coords] of days.entries()) {
  const day = tripDays[i];
  let along = 0;
  let lastKept = -Infinity;
  for (const [j, c] of coords.entries()) {
    if (j > 0) along += metres(coords[j - 1], c);
    // Keep a point every ~25 m, and always the last one.
    if (along - lastKept < SPACING_M && j !== coords.length - 1) continue;
    lastKept = along;
    points.push([+c[0].toFixed(5), +c[1].toFixed(5), c[2] == null ? null : Math.round(c[2] * 10) / 10, Math.round(along), day]);
  }
  console.log(`  Day ${day}: ${(along / 1609.344).toFixed(1)} mi in the GPX`);
}

mkdirSync(path.dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify({ points }) + "\n");
console.log(`Wrote ${OUT}: ${points.length} points`);
