// Real geometry for the journey map. Run: npm run routes
//
// Fetches once and writes src/data/generated/routes.json (committed, so builds
// never call these services). Coordinates are [lng, lat], like GeoJSON.
//   - bus / road legs: routed by the public OSRM demo server on OSM data
//   - Zermatt → Zurich train: OSM route relations RE41 (Zermatt → Visp) and
//     IC 8 (Brig → Romanshorn, cut to Visp → Zürich HB), via the OSM API
//   - hike days: your GPX files in data/gpx/ (see readGpx below)
// Only public place coordinates are sent. Data © OpenStreetMap contributors, ODbL.

import { readdirSync, readFileSync, existsSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";

const OUT = "src/data/generated/routes.json";
const GPX_DIR = "data/gpx";
const UA = { "User-Agent": "trip-itinerary-site-build/1.0" };

// [lng, lat] for each place a leg starts or ends (match src/data/trip.ts STOPS).
const STOPS = Object.fromEntries(
  [...readFileSync("src/data/trip.ts", "utf8").matchAll(/(\w+): \{ name: "[^"]+", ll: \[([-\d.]+), ([-\d.]+)\] \}/g)].map(([, k, lat, lng]) => [
    k,
    [+lng, +lat],
  ]),
);

const ROAD_LEGS = [
  ["gva", "chamonix"],
  ["zinal", "grimentz"],
];
const RE41_ZERMATT_VISP = 19761068;
const IC8_BRIG_ROMANSHORN = 4421941;

// ---------- helpers ----------

const R = 6371008.8;
const rad = (d) => (d * Math.PI) / 180;
const round = ([x, y]) => [+x.toFixed(5), +y.toFixed(5)];

function metres(a, b) {
  const dLat = rad(b[1] - a[1]);
  const dLng = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const lengthKm = (line) => line.slice(1).reduce((s, p, i) => s + metres(line[i], p), 0) / 1000;

/** Douglas–Peucker with a tolerance in metres. */
function simplify(coords, tol) {
  if (coords.length < 3) return coords.map(round);
  const lat0 = coords[0][1];
  const xy = coords.map(([lon, lat]) => [rad(lon) * R * Math.cos(rad(lat0)), rad(lat) * R]);
  const keep = new Uint8Array(coords.length);
  keep[0] = keep[coords.length - 1] = 1;
  const stack = [[0, coords.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop();
    const [ax, ay] = xy[s];
    const [bx, by] = xy[e];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    let max = 0;
    let idx = -1;
    for (let i = s + 1; i < e; i++) {
      const d = Math.abs((bx - ax) * (ay - xy[i][1]) - (ax - xy[i][0]) * (by - ay)) / len;
      if (d > max) [max, idx] = [d, i];
    }
    if (max > tol) {
      keep[idx] = 1;
      stack.push([s, idx], [idx, e]);
    }
  }
  return coords.filter((_, i) => keep[i]).map(round);
}

const nearestIndex = (line, p) => line.reduce((best, q, i) => (metres(q, p) < metres(line[best], p) ? i : best), 0);
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function getJson(url) {
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`${res.status} for ${url}`);
  return res.json();
}

// ---------- roads ----------

async function osrm(a, b) {
  const d = await getJson(`https://router.project-osrm.org/route/v1/driving/${a.join(",")};${b.join(",")}?overview=full&geometries=geojson`);
  if (d.code !== "Ok") throw new Error(`OSRM ${d.code} for ${a} → ${b}`);
  return d.routes[0].geometry.coordinates;
}

// ---------- rail ----------

/** A train route relation's track, as one line in member order, plus its named stops. */
async function relationLine(id) {
  const full = await getJson(`https://api.openstreetmap.org/api/0.6/relation/${id}/full.json`);
  const rel = full.elements.find((e) => e.type === "relation" && e.id === id);
  const nodes = new Map(full.elements.filter((e) => e.type === "node").map((n) => [n.id, n]));
  const ways = new Map(full.elements.filter((e) => e.type === "way").map((w) => [w.id, w]));
  const track = rel.members.filter((m) => m.type === "way" && (m.role === "" || m.role === "route")).map((m) => ways.get(m.ref).nodes);

  let line = [];
  for (const w of track) {
    if (!line.length) {
      // Orient the first way towards the second.
      const next = track[1];
      line = next && (w[0] === next[0] || w[0] === next.at(-1)) ? [...w].reverse() : [...w];
      continue;
    }
    const end = line.at(-1);
    if (w[0] === end) line.push(...w.slice(1));
    else if (w.at(-1) === end) line.push(...[...w].reverse().slice(1));
    else throw new Error(`Relation ${id} (${rel.tags.name}) has a gap at node ${end}; check it on openstreetmap.org`);
  }
  const coords = line.map((n) => [nodes.get(n).lon, nodes.get(n).lat]);
  const stops = rel.members
    .filter((m) => m.type === "node" && m.role.startsWith("stop"))
    .map((m) => nodes.get(m.ref))
    .filter((n) => n?.tags?.name)
    .map((n) => ({ name: n.tags.name, at: [n.lon, n.lat] }));
  return { name: rel.tags.name, coords, stops };
}

function stopAt(rel, name) {
  const s = rel.stops.find((x) => x.name === name || x.name.startsWith(`${name} `));
  if (!s) throw new Error(`${rel.name} has no stop named ${name}; stops: ${rel.stops.map((x) => x.name).join(", ")}`);
  return s.at;
}

// ---------- GPX ----------

/**
 * Hike tracks, one per trail day, in order. Either:
 *   - one GPX file with a track (or track segment) per day, in day order, or
 *   - one GPX file per day; files are taken in name order (day-01.gpx, day-02.gpx, …).
 */
function readGpx() {
  if (!existsSync(GPX_DIR)) return [];
  const files = readdirSync(GPX_DIR)
    .filter((f) => f.toLowerCase().endsWith(".gpx"))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  // [lng, lat, elevation in metres or null]
  const pts = (xml) =>
    [...xml.matchAll(/<trkpt\b([^>]*?)(?:\/>|>([\s\S]*?)<\/trkpt>)/g)].map((m) => {
      const lat = +m[1].match(/lat="([-\d.]+)"/)[1];
      const lon = +m[1].match(/lon="([-\d.]+)"/)[1];
      const ele = m[2]?.match(/<ele>([-\d.]+)<\/ele>/)?.[1];
      return [lon, lat, ele == null ? null : +ele];
    });
  const days = [];
  for (const f of files) {
    const xml = readFileSync(path.join(GPX_DIR, f), "utf8");
    const tracks = [...xml.matchAll(/<trk\b[\s\S]*?<\/trk>/g)].map((m) => m[0]);
    // One file per day: join everything in it. One big file: a track per day, or else a segment per day.
    if (files.length > 1) days.push({ from: f, coords: pts(xml) });
    else if (tracks.length > 1) tracks.forEach((t, i) => days.push({ from: `${f} track ${i + 1}`, coords: pts(t) }));
    else [...xml.matchAll(/<trkseg\b[\s\S]*?<\/trkseg>/g)].forEach((m, i) => days.push({ from: `${f} segment ${i + 1}`, coords: pts(m[0]) }));
  }
  return days.filter((d) => d.coords.length > 1);
}

// ---------- build ----------

const routes = {};

for (const [a, b] of ROAD_LEGS) {
  const coords = simplify(await osrm(STOPS[a], STOPS[b]), 15);
  routes[`${a}>${b}`] = { coords, km: +lengthKm(coords).toFixed(1), source: "OSRM driving route on OSM data" };
  await sleep(1100); // be polite to the demo server
}

const re41 = await relationLine(RE41_ZERMATT_VISP);
const ic8 = await relationLine(IC8_BRIG_ROMANSHORN);
const visp = stopAt(ic8, "Visp");
const zurich = stopAt(ic8, "Zürich Hauptbahnhof");
const ic8Part = ic8.coords.slice(nearestIndex(ic8.coords, visp), nearestIndex(ic8.coords, zurich) + 1);
const re41Part = re41.coords.slice(0, nearestIndex(re41.coords, stopAt(re41, "Visp")) + 1);
const train = simplify([...re41Part, ...ic8Part], 30);
routes["zermatt>zurich"] = {
  coords: train,
  km: +lengthKm(train).toFixed(1),
  source: `OSM relations ${RE41_ZERMATT_VISP} (${re41.name}) and ${IC8_BRIG_ROMANSHORN} (${ic8.name}, Visp → Zürich HB)`,
};

const hikes = readGpx();
const hikeOrder = [...readFileSync("src/data/trip.ts", "utf8").matchAll(/type: "hike", id: "(d\d+)", day: (\d+),[^}]*?from: "(\w+)", to: "(\w+)", mi: ([\d.]+)/g)];
if (hikes.length && hikes.length !== hikeOrder.length) {
  throw new Error(`Found ${hikes.length} GPX tracks in ${GPX_DIR} but the itinerary has ${hikeOrder.length} trail days`);
}
/** The nearest named pass, peak or hut to a point, from the OSM API (within ~500 m). */
async function nameNear([lng, lat]) {
  const d = 0.006;
  const res = await fetch(`https://api.openstreetmap.org/api/0.6/map.json?bbox=${lng - d},${lat - d},${lng + d},${lat + d}`, { headers: UA, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) return undefined;
  const els = (await res.json()).elements.filter(
    (e) => e.type === "node" && e.tags?.name && (["saddle", "peak"].includes(e.tags.natural) || e.tags.mountain_pass === "yes" || e.tags.tourism === "alpine_hut"),
  );
  const best = els.map((e) => ({ e, m: metres([e.lon, e.lat], [lng, lat]) })).sort((a, b) => a.m - b.m)[0];
  if (!best || best.m > 500) return undefined;
  return { name: best.e.tags.name, eleM: best.e.tags.ele ? parseFloat(best.e.tags.ele) : undefined, osm: `node ${best.e.id}` };
}

/** Elevation profile resampled to n points: [miles, feet]. */
function profile(coords, n = 80) {
  const cum = [0];
  for (let i = 1; i < coords.length; i++) cum.push(cum[i - 1] + metres(coords[i - 1], coords[i]));
  const total = cum.at(-1);
  const out = [];
  let j = 0;
  for (let k = 0; k <= n; k++) {
    const t = (total * k) / n;
    while (j < cum.length - 2 && cum[j + 1] < t) j++;
    const f = (t - cum[j]) / (cum[j + 1] - cum[j] || 1);
    const e = coords[j][2] + (coords[j + 1][2] - coords[j][2]) * f;
    out.push([+(t / 1609.344).toFixed(2), Math.round(e / 0.3048)]);
  }
  return out;
}

for (const [i, h] of hikes.entries()) {
  const [, id, day, from, to, mi] = hikeOrder[i];
  const coords = simplify(h.coords.map(([x, y]) => [x, y]), 5);
  const withEle = h.coords.filter((c) => c[2] != null);
  let high;
  if (withEle.length > 1) {
    const top = withEle.reduce((a, b) => (b[2] > a[2] ? b : a));
    const near = await nameNear(top);
    await sleep(500);
    // Prefer the mapped height of a named pass or peak; else the GPX's own.
    const eleM = near?.eleM && Math.abs(near.eleM - top[2]) < 60 ? near.eleM : top[2];
    high = { name: near?.name, ft: Math.round(eleM / 0.3048), at: round(top), source: near ? `OSM ${near.osm}` : "GPX" };
  }
  const km = lengthKm(h.coords);
  const gapStart = metres(coords[0], STOPS[from]);
  const gapEnd = metres(coords.at(-1), STOPS[to]);
  routes[`hike:${id}`] = {
    coords,
    km: +km.toFixed(1),
    high,
    profile: withEle.length > 1 ? profile(withEle) : undefined,
    source: `GPX: ${h.from}`,
  };
  const warn = gapStart > 3000 || gapEnd > 3000 ? `  ⚠ starts ${(gapStart / 1000).toFixed(1)} km from ${from}, ends ${(gapEnd / 1000).toFixed(1)} km from ${to}` : "";
  console.log(`  Day ${day}: ${h.from} → ${(km / 1.609344).toFixed(1)} mi (itinerary says ${mi}); high point ${high?.ft} ft${high?.name ? ` (${high.name})` : ""}${warn}`);
}

mkdirSync(path.dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify({ attribution: "© OpenStreetMap contributors (ODbL); roads routed with OSRM", routes }, null, 1) + "\n");
console.log(`Wrote ${OUT}: ${Object.keys(routes).length} routes${hikes.length ? "" : " (no GPX in data/gpx yet, so hike days stay straight)"}`);
for (const [k, r] of Object.entries(routes)) console.log(`  ${k}: ${r.coords.length} pts, ${r.km} km`);
