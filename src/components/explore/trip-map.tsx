"use client";
/*
 * The route explorer's map, after the Lofoten site's My trip map (themed-map.tsx, Dec 2026): the whole hike in one
 * colour on a quiet "Mono" base (or Satellite or Topo, the reader's pick, kept in the browser), with a round marker
 * where each night is. The page steers it: `focus` (an open day) frames that day, fades the rest and leaves only that
 * night's marker; `hover` (a day's
 * card under the pointer) lights its line up without moving the map. Each day's line and night marker can be clicked
 * (onDay). Along the foot an elevation profile to scrub, a dot following on the route. Full screen morphs out of the
 * map's box and back (map-morph.ts). Below lg it's a short picture of the route that a tap opens full screen.
 *
 * In the page's box, a night's marker, its mark on the elevation profile, or a day's line opens that day beside the map.
 * Full screen, the map stays where it is: a night's marker or mark opens a card about that stay (StayCard), and a
 * day's line lights up and opens a card about that day (DayCard), leaving the page as it was. With a day open, the day
 * tapped takes its place on the map and the profile (`shown`), so only one is ever picked.
 */
import "mapbox-gl/dist/mapbox-gl.css";
import type { GeoJSONSource, Map as MapboxMap, Marker } from "mapbox-gl";
import { AnimatePresence, motion } from "motion/react";
import { BedDoubleIcon, ChevronDownIcon, ExternalLinkIcon, HouseIcon, LayersIcon, MapPinIcon, PhoneIcon, UtensilsCrossedIcon, XIcon, Maximize2Icon, Minimize2Icon, MinusIcon, PlusIcon, ScanIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ElevationChart, type ChartPeak, type ChartPin } from "./elevation-chart";
import { BASE_LABEL, TRIP_BASES, TRIP_BASE_KEY, storeBase, storedBase, tripStyle, type BaseMap } from "./base-maps";
import { useMapMorph } from "./map-morph";
import { MAPBOX_TOKEN, hasMapboxToken } from "./mapbox";
import { needsBooking, type ExploreData, type ExploreDay, type LngLat, type ProfilePoint } from "./model";
import { registerMap } from "./registry";
import { Distance, Elevation } from "@/components/units/units";

/** The route's one colour, clay (as the markers and the page's accent), on every base map, white under it. */
const ROUTE = "#c8553d";
const CASING = "#ffffff";
const INK = "#1f2328";
const DIM = 0.35;
/** The elevation card's height (its title bar, the profile and the ends' names). */
const ELEV_H = 152;
const MAP_BTN = "grid size-9 place-items-center rounded-full bg-white text-[var(--lab-ink)] shadow-md transition hover:bg-[var(--lab-chip)]";

const HUT_SVG = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 11 9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/></svg>`;
const BED_SVG = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8"/><path d="M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4"/><path d="M12 4v6"/><path d="M2 18h20"/></svg>`;

/** Read loosely: @types/geojson isn't a direct dependency, so a clean install's feature type has no `properties`. */
const propsOf = (f: unknown) => (f as { properties?: Record<string, unknown> } | undefined)?.properties;
const lines = (ls: LngLat[][]) => ({ type: "Feature", properties: {}, geometry: { type: "MultiLineString", coordinates: ls } });

function useMedia(q: string) {
  return useSyncExternalStore(
    (on) => {
      const mq = window.matchMedia(q);
      mq.addEventListener("change", on);
      return () => mq.removeEventListener("change", on);
    },
    () => window.matchMedia(q).matches,
    () => false,
  );
}
/** Maps that have been taken down: an effect can still hold one for a moment while the page re-renders. */
const GONE = new WeakSet<MapboxMap>();
/** A map still on the page with the route drawn on its style (not mid-switch between base maps). */
const drawn = (m: MapboxMap | null): m is MapboxMap => !!m && !GONE.has(m) && !!(m as unknown as { style?: unknown }).style && !!m.getLayer("w-route");
/** Below lg the map sits in the page's flow, above the days. */
export const NARROW = "(max-width: 1023.98px)";

export function TripMap({
  data,
  focus,
  hover,
  peak = null,
  onDay,
}: {
  data: ExploreData;
  /** The open day: framed, the rest faded. */
  focus: number | null;
  /** Lines lit up under the pointer, without moving the map. */
  hover: LngLat[][] | null;
  /** The day whose high point to mark (its card or High point row under the pointer). */
  peak?: number | null;
  onDay: (day: number) => void;
}) {
  const narrow = useMedia(NARROW);
  const coarse = useMedia("(pointer: coarse)");
  const [full, setFull] = useState(false);
  const compact = narrow && !full;
  const { frame, inner, open: openFull, close: closeFull } = useMapMorph(full, setFull);
  const el = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapboxMap | null>(null);
  const [base, setBase] = useState<BaseMap>("mono");
  const baseRef = useRef<BaseMap>("mono");
  const [styleGen, setStyleGen] = useState(0);
  const [three, setThree] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [profileOn, setProfileOn] = useState(true);
  const [dot, setDot] = useState<LngLat | null>(null);
  // A day's line under the pointer on the map itself.
  const [mapHover, setMapHover] = useState<number | null>(null);
  // The night whose stay card is open.
  const [stay, setStay] = useState<number | null>(null);
  // Full screen: the day whose card is open (its line clicked on the map).
  const [dayCard, setDayCard] = useState<number | null>(null);
  // The one day picked on the map: its line, night marker, profile and framing. Full screen with a day open, another
  // day's card (or its stay's) takes over from the open day, so two days are never picked at once; closed, it's back.
  const shown = full && focus !== null ? (dayCard ?? stay ?? focus) : focus;
  // The picked day's high point under the pointer on its profile.
  const [peakHover, setPeakHover] = useState(false);
  /** The last framing, run again when the box changes size, until the reader moves the map by hand. */
  const refit = useRef<((duration: number) => void) | null>(null);
  const moved = useRef(false);
  /** When it last went in or out of full screen. */
  const fullAt = useRef(-Infinity);
  /** The camera's tilt: 3D's, or flat. */
  const tilt = useRef(0);
  /** The base map asked for last: an earlier one still loading gives way to it. */
  const asked = useRef<BaseMap | null>(null);
  const picker = useRef<HTMLDivElement>(null);
  /** A night's marker: in the page's box, its day opens in the day card beside the map. Full screen, its stay's card
   *  opens on the map, and the map stays where it is. */
  const elev = profileOn && !compact;
  const pickNight = (n: number) => {
    if (!full) return onDay(n);
    setDayCard(null);
    setStay(n);
  };
  /** A day's line: in the page's box, its day opens beside the map. Full screen, only its card opens (the line lit), so
   *  the map stays put and the page is as it was when full screen closes. */
  const pickDay = (n: number) => {
    if (!full) return onDay(n);
    setStay(null);
    setDayCard(n);
    // The last day's profile goes with it, and what was marked from it.
    setDot(null);
    setPeakHover(false);
  };
  /**
   * A night's dot on the elevation profile: in the page's box, its day opens beside the map. Full screen, as on the
   * Lofoten site, its stay's card opens on the map, and the map keeps its zoom, moving only if the stay is out of sight
   * or under a card, and then just far enough to bring it into the clear part. Its marker pulses twice, so the eye finds it.
   */
  const pickNightOnProfile = (n: number) => {
    if (!full) return onDay(n);
    const d = data.days.find((x) => x.day === n);
    if (!d || !drawn(map)) return;
    setDayCard(null);
    setStay(n);
    const box = map.getContainer();
    const w = box.clientWidth,
      h = box.clientHeight;
    // The part of the map no card covers: on a phone above the stay card; wider, left of it and above the elevation card.
    const room = narrow ? { top: 60, bottom: Math.round(h * 0.5), left: 20, right: 20 } : { top: 60, bottom: elev ? ELEV_H + 40 : 60, left: 40, right: Math.min(w * 0.55, 400) };
    const q = map.project(d.night.ll);
    const inside = q.x >= room.left && q.x <= w - room.right && q.y >= room.top && q.y <= h - room.bottom;
    if (!inside) map.easeTo({ center: d.night.ll, padding: room, duration: 700 });
    const node = el.current?.querySelector<HTMLElement>(`.trip-night[data-day="${n}"]`);
    node?.animate([{ scale: "1" }, { scale: "1.45" }, { scale: "1" }], { duration: 520, iterations: 2, easing: "ease-in-out" });
  };
  const live = useRef({ pickDay, shown, pickNight });
  useEffect(() => {
    live.current = { pickDay, shown, pickNight };
  });
  // Going in or out of full screen closes the cards; another day opened closes a stay's card, and a day's card that
  // isn't that day's.
  const [cardKey, setCardKey] = useState(`${full}-${focus}`);
  if (cardKey !== `${full}-${focus}`) {
    const fullChanged = !cardKey.startsWith(`${full}-`);
    setCardKey(`${full}-${focus}`);
    // The map moves under a still pointer: what it was over isn't any more.
    if (mapHover !== null) setMapHover(null);
    if (stay !== null) setStay(null);
    if (dayCard !== null && (fullChanged || dayCard !== focus)) setDayCard(null);
  }
  // A phone's small picture of an open day keeps clear of the expand button, so the night's marker is never under it.
  const pad = useMemo(() => (compact ? { top: 20, right: focus === null ? 20 : 64, bottom: 20, left: 20 } : { top: 60, right: narrow ? 56 : 80, bottom: elev ? ELEV_H + 40 : 60, left: narrow ? 20 : 60 }), [compact, elev, narrow, focus]);

  // ---------- the map, built once ----------
  useEffect(() => {
    if (!el.current || !hasMapboxToken) return;
    let dead = false;
    let m: MapboxMap | null = null;
    const markers: Marker[] = [];
    let ro: ResizeObserver | null = null;
    (async () => {
      const mapboxgl = (await import("mapbox-gl")).default;
      const first = storedBase(TRIP_BASE_KEY, TRIP_BASES);
      const style = await tripStyle(first).catch(() => "mapbox://styles/mapbox/outdoors-v12");
      if (dead || !el.current) return;
      baseRef.current = first;
      setBase(first);
      m = new mapboxgl.Map({
        container: el.current,
        accessToken: MAPBOX_TOKEN,
        style: style as string,
        bounds: data.bounds,
        fitBoundsOptions: { padding: 40 },
        attributionControl: false,
        pitchWithRotate: false,
        dragRotate: false,
        cooperativeGestures: window.matchMedia("(pointer: coarse)").matches,
      });
      m.addControl(new mapboxgl.AttributionControl({ compact: true }), "bottom-right");
      if (process.env.NODE_ENV === "development") (window as unknown as { __tripMap?: MapboxMap }).__tripMap = m;

      // Each style (the first, and each base map picked after): the route on top, and what was picked drawn again.
      m.on("style.load", () => {
        if (!m) return;
        addLayers(m, data);
        registerMap(m);
        setMap(m);
        setStyleGen((g) => g + 1);
      });

      m.on("mousemove", "w-hit", (e) => {
        const p = propsOf(e.features?.[0]) as { day: number; title: string } | undefined;
        if (!p || !m) return;
        // A tap on a touch screen sends this too, with no leaving after it: the line would stay lit.
        if (!window.matchMedia("(hover: hover)").matches) return;
        m.getCanvas().style.cursor = "pointer";
        setMapHover(p.day);
      });
      m.on("mouseleave", "w-hit", () => {
        if (m) m.getCanvas().style.cursor = "";
        setMapHover(null);
      });
      m.on("click", "w-hit", (e) => {
        const p = propsOf(e.features?.[0]) as { day: number } | undefined;
        if (p) live.current.pickDay(p.day);
      });

      // Where each night is: a round dark marker with a hut or a bed, opening its day.
      for (const d of data.days) {
        const node = document.createElement("button");
        node.type = "button";
        node.className = "trip-night";
        node.dataset.day = String(d.day);
        node.innerHTML = d.night.kind === "Hut" ? HUT_SVG : BED_SVG;
        node.setAttribute("aria-label", `Night ${d.day} · ${d.night.kind ? `${d.night.kind}: ` : ""}${d.night.name}`);
        node.addEventListener("click", (e) => {
          e.stopPropagation();
          live.current.pickNight(d.day);
        });
        markers.push(new mapboxgl.Marker({ element: node }).setLngLat(d.night.ll).addTo(m));
      }
      // The start, named.
      const start = document.createElement("div");
      start.className = "trip-start";
      start.innerHTML = `<span></span><b></b>`;
      start.querySelector("b")!.textContent = data.from;
      markers.push(new mapboxgl.Marker({ element: start, anchor: "left", offset: [-5, 0] }).setLngLat(data.days[0].line[0]).addTo(m));

      // Moved by hand (not by a framing): a resize no longer refits.
      for (const ev of ["dragstart", "zoomstart", "rotatestart", "pitchstart"] as const) m.on(ev, (e) => void ((e as { originalEvent?: Event }).originalEvent && (moved.current = true)));
      ro = new ResizeObserver(() => {
        m?.resize();
        // In or out of full screen, the morph and the framing below see to the view.
        if (!moved.current && performance.now() - fullAt.current > 700) refit.current?.(0);
      });
      ro.observe(el.current);
    })();
    return () => {
      dead = true;
      ro?.disconnect();
      markers.forEach((x) => x.remove());
      if (m) GONE.add(m);
      m?.remove();
      setMap(null);
    };
  }, [data]);

  // Two fingers to pan only while the map is in the page's flow on a touch screen; full screen, one finger pans.
  useEffect(() => {
    if (map && !GONE.has(map)) map.setCooperativeGestures(coarse && !full);
  }, [map, coarse, full]);

  // Full screen: the page under it doesn't scroll, and the header steps aside (explore.css).
  useEffect(() => {
    if (!full) return;
    const html = document.documentElement;
    const was = html.style.overflow;
    html.style.overflow = "hidden";
    html.setAttribute("data-map-full", "");
    return () => {
      html.style.overflow = was;
      html.removeAttribute("data-map-full");
    };
  }, [full]);

  // ---------- what's picked: the day's line at full strength, the rest faded, and only its own night's marker ----------
  useEffect(() => {
    // Not the night before's too, where the day starts: only where we sleep that day.
    el.current?.querySelectorAll<HTMLElement>(".trip-night").forEach((n) => n.toggleAttribute("data-off", shown !== null && Number(n.dataset.day) !== shown));
    if (!drawn(map)) return;
    const d = data.days.find((x) => x.day === shown);
    map.setPaintProperty("w-route", "line-opacity", d ? DIM : 1);
    map.setPaintProperty("w-casing", "line-opacity", d ? DIM : 1);
    (map.getSource("w-pick") as GeoJSONSource | undefined)?.setData(lines(d ? [d.line] : []) as never);
  }, [map, shown, data, styleGen]);

  // ---------- the framing: a day opened (or closed) is framed. Full screen, or the elevation card folded, only reframes
  // a map the reader hasn't moved; a new base map never does ----------
  const wasFull = useRef(full);
  const movedInBox = useRef(false);
  const framed = useRef<{ map: MapboxMap; focus: number | null } | null>(null);
  // Noted before the box's new size is reported, so that report doesn't refit over the morph.
  useLayoutEffect(() => {
    fullAt.current = performance.now();
  }, [full]);
  useEffect(() => {
    if (!map || GONE.has(map)) return;
    const firstTime = framed.current?.map !== map;
    const newDay = framed.current?.focus !== focus;
    framed.current = { map, focus };
    const opened = full && !wasFull.current;
    const closed = !full && wasFull.current;
    wasFull.current = full;
    if (opened) movedInBox.current = moved.current;
    map.resize();
    const fit = (duration: number) => {
      // The day picked when it runs: picking another one full screen doesn't move the map, but the frame button frames it.
      const d = data.days.find((x) => x.day === live.current.shown);
      const opts = { padding: pad, duration, pitch: tilt.current };
      if (d) map.fitBounds(d.bounds, { ...opts, maxZoom: 13.5 });
      else map.fitBounds(data.bounds, opts);
    };
    refit.current = fit;
    // Back from full screen, the morph has already brought it to the view it had in its box. (Framed again if the reader
    // hadn't moved it there: nothing to see, unless full screen opened before the map was ready or its card was folded.)
    if (closed && !newDay) {
      moved.current = movedInBox.current;
      if (!moved.current) fit(300);
      return void map.triggerRepaint();
    }
    if (!firstTime && !newDay && moved.current) return;
    moved.current = false;
    fit(firstTime ? 0 : 900);
  }, [map, focus, data, full, pad]);

  // ---------- lit up under the pointer: a day's card, or a day's line on the map ----------
  useEffect(() => {
    if (!drawn(map)) return;
    const own = data.days.find((x) => x.day === (mapHover ?? (full && shown === null ? dayCard : null)));
    const ls = hover ?? (own ? [own.line] : []);
    (map.getSource("w-hover") as GeoJSONSource | undefined)?.setData(lines(ls) as never);
  }, [map, hover, mapHover, dayCard, full, shown, data, styleGen]);

  // ---------- the high point under the pointer (the High point row, a day's card, or its dot on the profile): a black
  // dot on the map, as on the profile (its name is there, and in the row) ----------
  const peakDay = peak ?? (peakHover ? shown : null);
  useEffect(() => {
    if (!drawn(map) || peakDay == null) return;
    const d = data.days.find((x) => x.day === peakDay);
    if (!d) return;
    let marker: Marker | null = null;
    let alive = true;
    void import("mapbox-gl").then(({ default: mapboxgl }) => {
      if (!alive || GONE.has(map)) return;
      const node = document.createElement("div");
      node.className = "trip-peak";
      node.ariaLabel = `${d.high.name ?? "High point"}, ${d.high.ft.toLocaleString("en-US")} ft`;
      marker = new mapboxgl.Marker({ element: node }).setLngLat(d.high.ll).addTo(map);
    });
    return () => {
      alive = false;
      marker?.remove();
    };
  }, [map, peakDay, data, styleGen]);

  // ---------- the profile's dot ----------
  useEffect(() => {
    if (!drawn(map)) return;
    (map.getSource("w-dot") as GeoJSONSource | undefined)?.setData(
      (dot ? { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: dot } } : { type: "FeatureCollection", features: [] }) as never,
    );
  }, [map, dot, styleGen]);

  // ---------- 3D (Satellite and Topo only) ----------
  useEffect(() => {
    if (!drawn(map)) return;
    const on = three && base !== "mono";
    map.setTerrain(on ? { source: "w-dem", exaggeration: 1.3 } : null);
    tilt.current = on ? 55 : 0;
    // Only when it changes: easing to the tilt it has cut short whatever move was under way.
    if (Math.abs(map.getPitch() - tilt.current) > 0.5) map.easeTo({ pitch: tilt.current, duration: 800 });
  }, [map, three, base, styleGen]);

  /** The zoom buttons are the reader's move too, so nothing refits over it; the frame button takes it back. */
  const zoom = (by: 1 | -1) => {
    moved.current = true;
    if (by > 0) map?.zoomIn();
    else map?.zoomOut();
  };
  const reframe = () => {
    moved.current = false;
    refit.current?.(800);
  };

  async function pickBase(b: BaseMap) {
    setPickerOpen(false);
    asked.current = b;
    if (!map || b === baseRef.current) return;
    const style = await tripStyle(b).catch(() => null);
    if (!style || asked.current !== b || GONE.has(map)) return;
    baseRef.current = b;
    setBase(b);
    storeBase(TRIP_BASE_KEY, b);
    // diff: false, always a fresh style. Mono and Topo are both Mapbox Outdoors, so by default Mapbox patches one into the
    // other: that drops the route (it isn't in either) and never says the style has loaded, so it wasn't drawn again.
    map.setStyle(style as string, { diff: false } as never);
  }

  // The base map menu closes with a press anywhere else.
  useEffect(() => {
    if (!pickerOpen) return;
    const away = (e: PointerEvent) => {
      if (!picker.current?.contains(e.target as Node)) setPickerOpen(false);
    };
    window.addEventListener("pointerdown", away, true);
    return () => window.removeEventListener("pointerdown", away, true);
  }, [pickerOpen]);

  const picked = data.days.find((d) => d.day === shown);
  // As on the Lofoten site: with a day open, the profile is that day's alone, its ends named; else the whole hike.
  const profile = useMemo(() => {
    if (!picked) return { points: data.profile, ends: [data.from, data.to] as [string, string] };
    const [a, b] = picked.span;
    return { points: data.profile.filter((p) => p[0] >= a - 0.01 && p[0] <= b + 0.01), ends: [picked.from, picked.to] as [string, string] };
  }, [data, picked]);
  // What's lit on the map (a day's card, or its line, under the pointer) is lit on the whole hike's profile too.
  const lit = useMemo<[number, number] | null>(() => {
    if (picked) return null;
    const d = data.days.find((x) => x.day === mapHover) ?? data.days.find((x) => hover?.[0] === x.line);
    return d ? d.span : null;
  }, [picked, data.days, mapHover, hover]);
  // The open day's high point on its profile: the top of its line, named with the trip's name and height. Pointing at
  // it marks it on the map, as the High point row does.
  const chartPeak = useMemo<ChartPeak | null>(() => {
    if (!picked) return null;
    const top = profile.points.reduce((b, p) => (p[1] > b[1] ? p : b), profile.points[0]);
    return top ? { k: top[0], name: picked.high.name ?? "High point", ft: picked.high.ft, m: picked.high.m, onHover: setPeakHover } : null;
  }, [picked, profile]);
  // A dot for each night along the whole hike's profile, opening its stay. A day's own profile has none.
  const pins: ChartPin[] = picked
    ? []
    : data.days.map((d) => ({ k: d.span[1], title: `Night ${d.day} · ${d.night.name}`, color: ROUTE, onClick: () => pickNightOnProfile(d.day) }));
  const stayDay = data.days.find((d) => d.day === stay);
  const cardDay = full ? data.days.find((d) => d.day === dayCard) : undefined;

  if (!hasMapboxToken) {
    return <div className="absolute inset-0 grid place-items-center bg-[var(--lab-sea)] text-sm text-[var(--lab-stone)]">The map needs NEXT_PUBLIC_MAPBOX_TOKEN</div>;
  }

  return (
    // data-compact: a phone's small picture of the route. The whole hike's is too small for the stays' markers (they show
    // full screen); an open day's shows that night's.
    <div ref={frame} data-compact={compact ? (shown === null ? "hike" : "day") : undefined} style={{ "--map-foot": compact ? "0px" : elev ? `${ELEV_H + 12}px` : "52px" } as React.CSSProperties} className={full ? "fixed inset-0 z-[95] bg-[var(--lab-sea)]" : "absolute inset-0"}>
      <div ref={inner} className="absolute inset-0">
        {/* Mapbox sets its container to position: relative, so it fills the positioned box around it. */}
        <div ref={el} className="h-full w-full" />

        {compact ? (
          // A phone's picture of the route: a tap opens it full screen, where its buttons and profile are.
          <button type="button" onClick={openFull} aria-label="Open the map full screen" className="absolute inset-0 z-10 flex items-end justify-end p-3">
            <span className={MAP_BTN} aria-hidden>
              <Maximize2Icon className="size-4" />
            </span>
          </button>
        ) : (
          <>
            <div className="absolute top-3 right-3 z-10 flex flex-col items-end gap-2">
              <button type="button" onClick={full ? closeFull : openFull} aria-label={full ? "Close full screen" : "Full screen"} title={full ? "Close full screen" : "Full screen"} className={MAP_BTN}>
                {full ? <Minimize2Icon className="size-4" /> : <Maximize2Icon className="size-4" />}
              </button>
              <div ref={picker} className="relative">
                <button type="button" onClick={() => setPickerOpen((o) => !o)} aria-expanded={pickerOpen} aria-haspopup="menu" aria-label={`Base map: ${BASE_LABEL[base]}`} title="Base map" className={MAP_BTN}>
                  <LayersIcon className="size-4" />
                </button>
                {pickerOpen && (
                  <div role="menu" aria-label="Base map" className="absolute top-0 right-11 w-36 rounded-[16px] bg-white p-1.5 font-sans text-sm shadow-xl">
                    {TRIP_BASES.map((b) => (
                      <button key={b} type="button" role="menuitemradio" aria-checked={b === base} onClick={() => void pickBase(b)} className={`flex w-full items-center justify-between rounded-[10px] px-3 py-2 text-left transition ${b === base ? "bg-[var(--lab-pick)] font-medium" : "hover:bg-[var(--lab-chip)]"}`}>
                        {BASE_LABEL[b]}
                        {b === base && <span className="size-1.5 rounded-full bg-[var(--lab-ink)]" aria-hidden />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {/* No 3D on Mono: it's for Satellite and Topo. */}
              {base !== "mono" && (
                <button type="button" onClick={() => setThree((t) => !t)} aria-pressed={three} title="3D" className={`${MAP_BTN} text-xs font-semibold ${three ? "bg-[var(--lab-ink)]! text-white!" : ""}`}>
                  3D
                </button>
              )}
              <div className="flex flex-col overflow-hidden rounded-full bg-white shadow-md">
                <button type="button" aria-label="Zoom in" onClick={() => zoom(1)} className="grid size-9 place-items-center transition hover:bg-[var(--lab-chip)]">
                  <PlusIcon className="size-4" />
                </button>
                <button type="button" aria-label="Zoom out" onClick={() => zoom(-1)} className="grid size-9 place-items-center transition hover:bg-[var(--lab-chip)]">
                  <MinusIcon className="size-4" />
                </button>
              </div>
              <button type="button" aria-label={picked ? `Show all of Day ${picked.day}` : "Show the whole route"} title={picked ? `All of Day ${picked.day}` : "The whole route"} onClick={reframe} className={MAP_BTN}>
                <ScanIcon className="size-4" />
              </button>
            </div>

            {/* The elevation card, as on the Lofoten site: across the whole map's foot, a title bar that folds it away (to a
                pill at the bottom left) and holds the reading under the pointer, then the profile. */}
            {profileOn ? (
              <section aria-label="Elevation" style={{ height: ELEV_H }} className="absolute right-3 bottom-3 left-3 z-10 rounded-[16px] border border-black/5 bg-white/90 font-sans shadow-lg backdrop-blur-md">
                <div className="flex h-[34px] items-center border-b border-black/5 px-3">
                  <button type="button" onClick={() => setProfileOn(false)} aria-expanded className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--lab-stone)] transition hover:text-[var(--lab-ink)]">
                    {picked ? `Elevation · Day ${picked.day}` : "Elevation"}
                    <ChevronDownIcon className="size-3.5" aria-hidden />
                  </button>
                </div>
                <div className="px-3 pt-1.5 pb-1.5">
                  <ElevationChart
                    key={picked?.day ?? 0}
                    label={picked ? `Elevation on Day ${picked.day}` : "Elevation across the whole hike"}
                    points={profile.points}
                    ends={profile.ends}
                    highlight={lit}
                    onHover={(p: ProfilePoint | null) => setDot(p ? [p[2], p[3]] : null)}
                    height={88}
                    pins={pins}
                    peak={chartPeak}
                  />
                </div>
              </section>
            ) : (
              <div className="absolute bottom-3 left-3 z-10 rounded-full bg-white/95 px-4 py-2 font-sans shadow-lg backdrop-blur-sm">
                <button type="button" onClick={() => setProfileOn(true)} aria-expanded={false} className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--lab-stone)] transition hover:text-[var(--lab-ink)]">
                  Elevation
                  <ChevronDownIcon className="size-3.5 -rotate-90" aria-hidden />
                </button>
              </div>
            )}
            <AnimatePresence>
              {stayDay && (
                <StayCard
                  key="stay"
                  d={stayDay}
                  bottom={elev ? ELEV_H + 24 : 60}
                  onClose={() => setStay(null)}
                />
              )}
              {cardDay && !stayDay && <DayCard key="day" d={cardDay} bottom={elev ? ELEV_H + 24 : 60} onClose={() => setDayCard(null)} />}
            </AnimatePresence>
          </>
        )}
      </div>
    </div>
  );
}

/** The route and what lights up on it, added to each style. Classic styles have no slots, so it goes on top as added. */
function addLayers(map: MapboxMap, data: ExploreData) {
  const color = ROUTE;
  const round = { "line-cap": "round", "line-join": "round" } as const;
  const empty = { type: "FeatureCollection", features: [] };
  map.addSource("w-days", {
    type: "geojson",
    data: {
      type: "FeatureCollection",
      features: data.days.map((d) => ({ type: "Feature", properties: { day: d.day, title: `${d.from} → ${d.to}` }, geometry: { type: "LineString", coordinates: d.line } })),
    } as never,
  });
  map.addSource("w-pick", { type: "geojson", data: empty as never });
  map.addSource("w-hover", { type: "geojson", data: empty as never });
  map.addSource("w-dot", { type: "geojson", data: empty as never });
  map.addSource("w-dem", { type: "raster-dem", url: "mapbox://mapbox.mapbox-terrain-dem-v1", tileSize: 512, maxzoom: 14 });
  map.addLayer({ id: "w-casing", type: "line", source: "w-days", layout: round, paint: { "line-color": CASING, "line-width": 7 } });
  map.addLayer({ id: "w-route", type: "line", source: "w-days", layout: round, paint: { "line-color": color, "line-width": 4 } });
  // What's lit: a soft glow under it, then the line at full strength.
  for (const src of ["w-pick", "w-hover"]) {
    map.addLayer({ id: `${src}-glow`, type: "line", source: src, layout: round, paint: { "line-color": color, "line-width": 16, "line-blur": 6, "line-opacity": src === "w-pick" ? 0.35 : 0.5 } });
    map.addLayer({ id: `${src}-casing`, type: "line", source: src, layout: round, paint: { "line-color": CASING, "line-width": 8 } });
    map.addLayer({ id: `${src}-line`, type: "line", source: src, layout: round, paint: { "line-color": color, "line-width": 5 } });
  }
  map.addLayer({ id: "w-hit", type: "line", source: "w-days", layout: round, paint: { "line-color": "#000", "line-width": 18, "line-opacity": 0 } });
  map.addLayer({ id: "w-dot", type: "circle", source: "w-dot", paint: { "circle-radius": 7, "circle-color": "#ffffff", "circle-stroke-color": INK, "circle-stroke-width": 3 } });
}

const dayFmt = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

const cardIn = {
  initial: { opacity: 0, scale: 0.94, y: 10 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.97, transition: { duration: 0.15 } },
  transition: { type: "spring", stiffness: 240, damping: 30 },
} as const;

/** The map's cards (full screen): one slim strip across the map's width, just above the elevation card. */
const STRIP = "absolute right-3 left-3 z-30 flex flex-wrap items-center gap-x-5 gap-y-2 sm:gap-y-2.5 rounded-[18px] bg-[var(--lab-card)] py-2.5 pr-11 pl-3.5 sm:py-3 sm:pr-12 sm:pl-4 font-sans text-[var(--lab-ink)] shadow-xl";

function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button type="button" aria-label="Close" onClick={onClose} className="absolute top-2.5 right-2.5 grid size-6 sm:right-3 sm:size-7 place-items-center rounded-full bg-[var(--lab-chip)] transition-colors hover:bg-[var(--lab-chip-2)] sm:top-1/2 sm:-translate-y-1/2">
      <XIcon className="size-3.5" />
    </button>
  );
}

/** A day's card: its date and route, then its numbers in a row (under them on a phone). */
function DayCard({ d, bottom, onClose }: { d: ExploreDay; bottom: number; onClose: () => void }) {
  const tiles = [
    ["Distance", <Distance key="d" {...d.distance} decimals={1} />],
    ["Ascent", <Elevation key="a" m={d.ascent.m} ft={d.ascent.ft} />],
    ["Descent", <Elevation key="s" m={d.descent.m} ft={d.descent.ft} />],
  ] as const;
  return (
    <motion.section {...cardIn} aria-label={`Day ${d.day}`} style={{ bottom, transformOrigin: "50% 100%" }} className={STRIP}>
      <div className="min-w-0 flex-1 basis-56">
        <p className="text-[11px] text-[var(--lab-stone)] sm:text-xs">
          Day {d.day} – {dayFmt.format(new Date(`${d.date}T00:00:00Z`))}
        </p>
        <h3 className="truncate text-sm leading-tight sm:text-lg font-light tracking-[-0.02em]">
          {d.from} → {d.to}
        </h3>
      </div>
      <dl className="grid grid-cols-3 gap-1.5 max-sm:w-full sm:flex">
        {tiles.map(([label, v], i) => (
          <div key={label} className={`rounded-[12px] px-2 py-1 sm:px-2.5 sm:py-1.5 ${i === 0 ? "bg-[var(--lab-accent)] text-white" : "bg-[var(--lab-chip)]"}`}>
            <dt className={`text-[9px] sm:text-[9.5px] tracking-[0.06em] uppercase ${i === 0 ? "opacity-85" : "text-[var(--lab-stone)]"}`}>{label}</dt>
            <dd className="text-[13px] leading-tight sm:text-sm whitespace-nowrap tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <CloseButton onClose={onClose} />
    </motion.section>
  );
}

/** A stay's card: the night and the stay's name, its room and meals (and booking status, if it isn't booked yet), and
 *  its address and how to reach it. */
function StayCard({ d, bottom, onClose }: { d: ExploreDay; bottom: number; onClose: () => void }) {
  const s = d.night;
  const Icon = s.kind === "Hut" ? HouseIcon : BedDoubleIcon;
  const chip = "inline-flex items-center gap-1 rounded-full bg-[var(--lab-chip)] px-2 py-0.5 sm:px-2.5";
  return (
    <motion.section {...cardIn} aria-label={s.name} style={{ bottom, transformOrigin: "50% 100%" }} className={`${STRIP} text-sm`}>
      <div className="flex min-w-0 flex-1 basis-56 items-center gap-2.5">
        <span className="grid size-7 shrink-0 sm:size-8 place-items-center rounded-full bg-[var(--lab-accent)] text-white">
          <Icon className="size-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] text-[var(--lab-stone)] sm:text-xs">
            Night {d.day} · {dayFmt.format(new Date(`${d.date}T00:00:00Z`))}
          </p>
          <h3 className="truncate text-sm leading-tight sm:text-lg font-light tracking-[-0.02em]">{s.name}</h3>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1 text-[11px] sm:gap-1.5 sm:text-xs">
        {s.kind && <span className={chip}>{s.kind}</span>}
        {s.room && (
          <span className={chip}>
            <BedDoubleIcon className="size-3" aria-hidden />
            {s.room}
          </span>
        )}
        {s.meals && (
          <span className={chip}>
            <UtensilsCrossedIcon className="size-3" aria-hidden />
            {s.meals}
          </span>
        )}
        {needsBooking(s.status) && <span className="rounded-full bg-[var(--lab-accent)]/12 px-2 py-0.5 sm:px-2.5 font-medium text-[#9c3a26]">{s.status}</span>}
      </div>
      {(s.address || s.phone || s.url) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--lab-stone)] sm:text-xs">
          {s.address && (
            <span className="inline-flex items-center gap-1">
              <MapPinIcon className="size-3.5 shrink-0" aria-hidden />
              {s.address}
            </span>
          )}
          {s.phone && (
            <a href={`tel:${s.phone.replace(/\s/g, "")}`} className="inline-flex items-center gap-1 whitespace-nowrap hover:text-[var(--lab-link)]">
              <PhoneIcon className="size-3.5 shrink-0" aria-hidden />
              <span className="tabular-nums">{s.phone}</span>
            </a>
          )}
          {s.url && (
            <a className="inline-flex items-center gap-1 font-medium text-[var(--lab-link)] underline underline-offset-2" href={s.url} target="_blank" rel="noopener noreferrer">
              Website
              <ExternalLinkIcon className="size-3" aria-hidden />
            </a>
          )}
        </div>
      )}
      <CloseButton onClose={onClose} />
    </motion.section>
  );
}
