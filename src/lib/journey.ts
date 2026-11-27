import routesFile from "@/data/generated/routes.json";
import { ITINERARY, STOPS, type HikeDay, type Lodging, type StopKey, type TravelDay } from "@/data/trip";
import { n0, n1 } from "@/lib/units";

// The whole trip as small steps for the scrolling journey (the site's only page):
// every flight, bus and train, each trail day, and each night. Built from
// ITINERARY, so editing src/data/trip.ts updates the page.
//
// Getting there is simplified: land in Geneva, take the bus straight to the
// first trail day's start, and stay there every night until Day 1. (trip.ts
// still has the booked Servoz and Le Lavancher stays for those nights; the
// page skips them.)
//
// Roads, the train and (once there are GPX files in data/gpx) the trail days
// follow real geometry from src/data/generated/routes.json; run `npm run
// routes` to rebuild it. Anything without a route there is a straight line
// (flights are great-circle arcs). Coordinates are [lng, lat], like Mapbox.

export type LngLat = [number, number];

type Route = { coords: LngLat[]; km: number; high?: { ft: number; name?: string }; profile?: [number, number][] };
const ROUTES = routesFile.routes as unknown as Record<string, Route>;

export type StepKind = "flight" | "arrive" | "bus" | "train" | "prep" | "walk" | "night";
export type Chapter = "there" | "crossing" | "home";

export interface Step {
  id: string;
  chapter: Chapter;
  date: string; // YYYY-MM-DD
  kind: StepKind;
  title: string;
  /** Pre-formatted pieces, joined with dots. */
  meta: string[];
  day?: number;
  /** A line the marker travels along as you scroll. */
  line?: LngLat[];
  /** A single place to show instead. */
  point?: LngLat;
  /** Place pins that belong to this step. */
  pins: StopKey[];
  /** Where you sleep. Only set on trail days. */
  stay?: Lodging;
  /** The day's AllTrails route, on trail days. */
  alltrails?: string;
  /** Trail-day numbers, in miles and feet. */
  stats?: {
    mi: number;
    upFt: number;
    downFt: number;
    high?: { ft: number; name?: string };
    /** Elevation profile from the GPX: [miles along, feet]. */
    profile?: [number, number][];
  };
  /** A stay of several nights in one card. */
  nights?: { count: number; until: string };
}

/** Places that only make sense zoomed out to the whole world. */
export const AIRPORTS = new Set<StopKey>(["kc", "gva", "zurich"]);

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** Points along the great circle between two [lng, lat] points. */
function greatCircle(a: LngLat, b: LngLat, n = 96): LngLat[] {
  const [l1, p1, l2, p2] = [rad(a[0]), rad(a[1]), rad(b[0]), rad(b[1])];
  const d = 2 * Math.asin(Math.sqrt(Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin((l2 - l1) / 2) ** 2));
  return Array.from({ length: n + 1 }, (_, i) => {
    const f = i / n;
    const A = Math.sin((1 - f) * d) / Math.sin(d);
    const B = Math.sin(f * d) / Math.sin(d);
    const x = A * Math.cos(p1) * Math.cos(l1) + B * Math.cos(p2) * Math.cos(l2);
    const y = A * Math.cos(p1) * Math.sin(l1) + B * Math.cos(p2) * Math.sin(l2);
    const z = A * Math.sin(p1) + B * Math.sin(p2);
    return [+deg(Math.atan2(y, x)).toFixed(4), +deg(Math.atan2(z, Math.hypot(x, y))).toFixed(4)];
  });
}

const ll = (k: StopKey): LngLat => [STOPS[k].ll[1], STOPS[k].ll[0]];

/** The real route for a leg if there is one (or the same road the other way), else a straight line. */
function leg(key: string, from: StopKey, to: StopKey): { line: LngLat[]; km?: number } {
  const r = ROUTES[key];
  if (r) return { line: r.coords, km: r.km };
  const back = ROUTES[key.split(">").reverse().join(">")];
  if (back) return { line: [...back.coords].reverse(), km: back.km };
  return { line: [ll(from), ll(to)] };
}
/** Transit shows a rough travel time rather than a distance. */
const timeMeta = (time?: string) => (time ? [time] : []);
const shortDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const name = (k: StopKey) => STOPS[k].name;

const TRAVEL_KIND: Record<string, StepKind> = { "✈️": "flight", "🛬": "arrive", "🚌": "bus", "🚆": "train" };

const nextDate = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + 864e5).toISOString().slice(0, 10);

/** A night. Only trail days carry the stay itself; other nights just name the town. */
function nightStep(id: string, chapter: Chapter, date: string, at: StopKey, stay?: Lodging, day?: number): Step {
  if (!day) stay = undefined;
  return {
    id: `${id}-night`,
    chapter,
    date,
    kind: "night",
    title: stay?.name ?? name(at),
    meta: [stay?.kind, stay?.meals].filter((m): m is string => !!m),
    day,
    point: ll(at),
    pins: [at],
    stay,
  };
}

function build(): Step[] {
  const firstHike = ITINERARY.findIndex((i) => i.type === "hike");
  const lastHike = ITINERARY.findLastIndex((i) => i.type === "hike");
  const trailStart = ITINERARY[firstHike] as HikeDay;
  // The bus into the mountains (its travel time is used for the simplified Geneva → trailhead leg).
  const preTrailBus = ITINERARY.slice(0, firstHike).find((i) => i.type === "travel" && TRAVEL_KIND[i.icon] === "bus") as TravelDay | undefined;
  const out: Step[] = [];

  ITINERARY.forEach((item, idx) => {
    const chapter: Chapter = idx < firstHike ? "there" : idx > lastHike ? "home" : "crossing";

    if (item.type === "hike") {
      const route = ROUTES[`hike:${item.id}`];
      if (item.before) {
        const bus = leg(`${item.before.from}>${item.from}`, item.before.from, item.from);
        out.push({
          id: `${item.id}-before`,
          chapter,
          date: item.date,
          kind: item.before.mode,
          title: `Bus ${name(item.before.from)} → ${name(item.from)}`,
          meta: timeMeta(item.before.time),
          day: item.day,
          line: bus.line,
          pins: [item.before.from, item.from],
        });
      }
      out.push({
        id: item.id,
        chapter,
        date: item.date,
        kind: "walk",
        title: `${name(item.from)} → ${name(item.to)}`,
        meta: [
          `${n1(item.mi)} mi`,
          `↑ ${n0(item.ascentFt)} ft`,
          `↓ ${n0(item.descentFt)} ft`,
          ...(route?.high ? [`high point ${n0(route.high.ft)} ft`] : []),
        ],
        stats: { mi: item.mi, upFt: item.ascentFt, downFt: item.descentFt, high: route?.high, profile: route?.profile },
        day: item.day,
        alltrails: item.alltrails,
        line: leg(`hike:${item.id}`, item.from, item.to).line,
        pins: [item.from, item.to],
      });
      if (item.after) {
        const bus = leg(`${item.to}>${item.after.to}`, item.to, item.after.to);
        out.push({
          id: `${item.id}-after`,
          chapter,
          date: item.date,
          kind: item.after.mode,
          title: `Bus ${name(item.to)} → ${name(item.after.to)}`,
          meta: timeMeta(item.after.time),
          day: item.day,
          line: bus.line,
          pins: [item.to, item.after.to],
        });
      }
      out.push(nightStep(item.id, chapter, item.date, item.after?.to ?? item.to, item.stay, item.day));
      return;
    }

    const kind = TRAVEL_KIND[item.icon] ?? "prep";

    if (chapter === "there" && kind !== "flight") {
      // Only the arrival counts here; the other pre-trail entries are replaced by the bus and Chamonix nights.
      if (kind !== "arrive") return;
      const bus = leg(`${item.to}>${trailStart.from}`, item.to, trailStart.from);
      out.push(
        { id: item.id, chapter, date: item.date, kind, title: item.title, meta: [], point: ll(item.to), pins: [item.to] },
        {
          id: `${item.id}-bus`,
          chapter,
          date: item.date,
          kind: "bus",
          title: `Bus ${name(item.to)} → ${name(trailStart.from)}`,
          meta: timeMeta(preTrailBus?.time),
          line: bus.line,
          pins: [item.to, trailStart.from],
        },
      );
      // Every night until Day 1 in one card.
      let last = item.date;
      let count = 1;
      while (nextDate(last) < trailStart.date) [last, count] = [nextDate(last), count + 1];
      out.push({
        ...nightStep("there", chapter, item.date, trailStart.from),
        meta: [`${count} night${count > 1 ? "s" : ""} · ${shortDate(item.date)} – ${shortDate(last)}`],
        nights: { count, until: last },
      });
      return;
    }

    const moving = item.from !== item.to;
    const route = moving && kind !== "flight" ? leg(`${item.from}>${item.to}`, item.from, item.to) : undefined;
    out.push({
      id: item.id,
      chapter,
      date: item.date,
      kind,
      title: item.title,
      meta: timeMeta(item.time),
      line: route?.line ?? (moving ? greatCircle(ll(item.from), ll(item.to)) : undefined),
      point: moving ? undefined : ll(item.to),
      pins: moving ? [item.from, item.to] : [item.to],
    });
    if (item.stay) out.push(nightStep(item.id, chapter, item.date, item.to, item.stay));
  });

  return out;
}

export const steps = build();

/** Every place some step pins, with its coordinates. */
export const places = Object.fromEntries(
  [...new Set(steps.flatMap((s) => s.pins))].map((k) => [k, { name: name(k), ll: ll(k) }]),
) as Record<StopKey, { name: string; ll: LngLat }>;

export const stepCounts = {
  flights: steps.filter((s) => s.kind === "flight").length,
  buses: steps.filter((s) => s.kind === "bus").length,
  trains: steps.filter((s) => s.kind === "train").length,
  nights: steps.filter((s) => s.kind === "night").reduce((n, s) => n + (s.nights?.count ?? 1), 0),
};
