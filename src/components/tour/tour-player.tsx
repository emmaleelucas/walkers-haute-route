"use client";

import "mapbox-gl/dist/mapbox-gl.css";
import type { GeoJSONSource, Map as MapboxMap, Marker } from "mapbox-gl";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MAPBOX_TOKEN, hasMapboxToken } from "@/components/explore/mapbox";
import { PAGES } from "@/lib/paths";
import { BASE_STYLE, PLAYBACK_BASES, PLAYBACK_BASE_KEY, storeBase, storedBase, type BaseMap } from "@/components/explore/base-maps";
import { FlyoverCards } from "./flyover-cards";
import { bearing, durationOf, sampleAt, type Tour, type TourNight, type TourSegment } from "./model";

// The 3D flyover (Playback on the Lofoten site): a chase camera follows a marker along the trail, one day at a time, on satellite imagery with
// terrain. Covered route is drawn bright in its day's colour; what's ahead is faded. Stats count up as it goes.
// It starts on its own and runs to the end; dragging the map pauses it. Ported from the Lofoten Long Crossing site.
// ?day=N starts at that day. Opened in place from the explorer (`inline`, inline-playback.tsx), it starts from the view
// of the explorer's map, grows out of its box and flies down; its way back flies out to that view and shrinks into it.
// Satellite or Topo underneath, the reader's pick (kept in the browser).

const PITCH = 62;
/** How long to hold at the end of each segment, with its full stats showing, before moving on (ms). */
const SEGMENT_PAUSE = 2000;
const WALK_ZOOM = 14.2;
/** How far behind and ahead the camera looks to set its heading, in km. Wider = steadier. */
const LOOK = [0.25, 0.6] as const;

type Stats = { km: number; up: number; down: number };

const featureOf = (s: TourSegment, coords: [number, number][]) => ({
  type: "Feature" as const,
  properties: { color: s.color },
  geometry: { type: "LineString" as const, coordinates: coords },
});
const lineOf = (s: TourSegment) => s.line.map((p) => [p[0], p[1]] as [number, number]);

/** The view of the map Playback was opened from, and its box on screen (null: scrolled out of sight). */
export type FromView = { center: [number, number]; zoom: number; bearing: number; pitch: number; box: { left: number; top: number; width: number; height: number } | null };
export type InlineLaunch = { day: number | null; from: FromView; onClose: () => void };

/** How long the layer takes to grow from the map's box, and to fly back out on the way back (ms). */
const LAUNCH_GROW = 700;
const LAUNCH_BACK = 1400;
const insetOf = (b: FromView["box"]) => (b ? `inset(${b.top}px ${window.innerWidth - b.left - b.width}px ${window.innerHeight - b.top - b.height}px ${b.left}px round 20px)` : "inset(0px 0px 0px 0px round 0px)");
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Mapbox Standard Satellite's settings: landmarks on, road names and fuel stations off. */
const SATELLITE_CONFIG = {
  basemap: {
    lightPreset: "day",
    showPointOfInterestLabels: true,
    densityPointOfInterestLabels: 5,
    fuelingStationModePointOfInterestLabels: "none",
    showTransitLabels: true,
    showRoadLabels: false,
    showPedestrianRoads: false,
  },
};
const styleFor = (b: BaseMap) => BASE_STYLE[b as Exclude<BaseMap, "mono">].playback;
const configFor = (b: BaseMap) => (BASE_STYLE[b as Exclude<BaseMap, "mono">].standard ? { config: SATELLITE_CONFIG } : {});

export function TourPlayer({ tour, inline }: { tour: Tour; inline?: InlineLaunch }) {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  const leaving = useRef(false);
  const [base, setBase] = useState<BaseMap>("satellite");
  const baseRef = useRef<BaseMap>("satellite");
  const slot = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapboxMap | null>(null);
  const markerRef = useRef<Marker | null>(null);

  // The playhead lives in a ref (the animation loop reads and writes it every frame); React gets a copy for the UI.
  const head = useRef({ seg: 0, km: 0, playing: false, moving: false, finished: false, bearing: 0, zoom: WALK_ZOOM, holdUntil: 0 });
  const flyToken = useRef(0);
  /** Set once someone uses the controls, so the opening fly doesn't undo it. */
  const touched = useRef({ any: false, paused: false });
  const [seg, setSeg] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [stats, setStats] = useState<Stats>({ km: 0, up: 0, down: 0 });
  const [ready, setReady] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  // At Zermatt: the finish card.
  const [ended, setEnded] = useState(false);
  /** The loop reads the speed from here. */
  const speedRef = useRef(1);
  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);
  /** Each night's map marker element; React fills in its label through a portal. */
  const [nightEls, setNightEls] = useState<{ night: TourNight; el: HTMLElement }[]>([]);

  const segments = tour.segments;

  // Walking done before each day, for the whole-route stats.
  const before = useMemo(() => {
    const out = [{ km: 0, up: 0 }];
    for (const s of segments) {
      const prev = out[out.length - 1];
      out.push({ km: prev.km + s.distance.km, up: prev.up + s.ascent.m });
    }
    return out;
  }, [segments]);

  // ---------- drawing ----------

  /** Redraw the covered route: every segment before `i` in full, plus segment `i` up to `km`. */
  const drawDone = useCallback(
    (i: number, all = false) => {
      const map = mapRef.current;
      const src = map?.getSource("t-done") as GeoJSONSource | undefined;
      if (!src) return;
      const upto = all ? segments.length : i;
      src.setData({ type: "FeatureCollection", features: segments.slice(0, upto).map((s) => featureOf(s, lineOf(s))) } as never);
    },
    [segments],
  );

  const drawHead = useCallback(
    (s: TourSegment, km: number) => {
      const map = mapRef.current;
      const p = sampleAt(s.line, km);
      const coords = s.line.slice(0, p.i + 1).map((q) => [q[0], q[1]] as [number, number]);
      coords.push(p.ll);
      (map?.getSource("t-current") as GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features: [featureOf(s, coords)] } as never);
      if (markerRef.current) {
        markerRef.current.setLngLat(p.ll);
        const el = markerRef.current.getElement();
        el.style.setProperty("--tour-color", s.color);
      }
      return p;
    },
    [],
  );

  /** The heading the chase camera wants at `km`: along the line, smoothed over a window around the marker. */
  const headingAt = useCallback((s: TourSegment, km: number) => {
    const [back, ahead] = LOOK;
    const a = sampleAt(s.line, Math.max(0, km - back)).ll;
    const b = sampleAt(s.line, Math.min(s.distance.km, km + ahead)).ll;
    return a[0] === b[0] && a[1] === b[1] ? head.current.bearing : bearing(a, b);
  }, []);

  const showStats = useCallback((km: number, up: number, down: number) => {
    setStats({ km, up, down });
  }, []);

  /** Fly to the start of segment `i` (or the current spot), then let the loop take over. */
  const flyToSeg = useCallback(
    (i: number, km = 0, duration = 1600) => {
      const map = mapRef.current;
      if (!map) return;
      const s = segments[i];
      const h = head.current;
      h.seg = i;
      h.km = km;
      h.finished = false;
      setEnded(false);
      h.holdUntil = 0;
      h.moving = true;
      setSeg(i);
      drawDone(i);
      const p = drawHead(s, km);
      showStats(km, p.up, p.down);
      const b = headingAt(s, km);
      const z = WALK_ZOOM;
      const padding = { top: map.getContainer().clientHeight * 0.3, bottom: 0, left: 0, right: 0 };
      // A newer fly (a quick double-click on Next) replaces this one; only the latest hands back to the loop.
      // The token goes up first: starting this fly ends the last one, and its moveend fires right away.
      const token = ++flyToken.current;
      map.flyTo({ center: p.ll, bearing: b, pitch: PITCH, zoom: z, padding, duration, essential: true });
      map.once("moveend", () => {
        if (token !== flyToken.current) return;
        h.moving = false;
        h.bearing = map.getBearing();
        h.zoom = map.getZoom();
      });
    },
    [segments, drawDone, drawHead, headingAt, showStats],
  );

  const play = useCallback(() => {
    touched.current = { any: true, paused: false };
    const h = head.current;
    if (h.finished) {
      flyToSeg(0, 0, 2500);
    } else {
      // Back to the marker first, in case the map was moved while paused.
      flyToSeg(h.seg, h.km, 900);
    }
    h.playing = true;
    setPlaying(true);
  }, [flyToSeg]);

  const pause = useCallback(() => {
    touched.current = { any: true, paused: true };
    head.current.playing = false;
    setPlaying(false);
  }, []);

  const step = useCallback(
    (dir: 1 | -1) => {
      touched.current.any = true;
      const h = head.current;
      const i = Math.max(0, Math.min(segments.length - 1, h.seg + dir));
      flyToSeg(i);
    },
    [segments.length, flyToSeg],
  );

  const finish = useCallback(() => {
    const map = mapRef.current;
    const h = head.current;
    h.playing = false;
    h.finished = true;
    setEnded(true);
    setPlaying(false);
    drawDone(0, true);
    (map?.getSource("t-current") as GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features: [] } as never);
    map?.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
    map?.fitBounds(tour.bounds, { padding: 80, pitch: 45, bearing: 0, duration: 3000 });
  }, [drawDone, tour.bounds]);

  // ---------- dragging through the day (the play card's profile) ----------
  const wasPlaying = useRef(false);
  const scrubStart = useCallback(() => {
    const h = head.current;
    if (h.moving) return;
    wasPlaying.current = h.playing;
    h.playing = false;
    touched.current.any = true;
  }, []);
  const scrubTo = useCallback(
    (km: number) => {
      const map = mapRef.current;
      const h = head.current;
      if (!map || h.moving) return;
      const s = segments[h.seg];
      h.km = Math.max(0, Math.min(s.distance.km, km));
      h.finished = false;
      setEnded(false);
      const p = drawHead(s, h.km);
      showStats(h.km, p.up, p.down);
      h.bearing = headingAt(s, h.km);
      map.jumpTo({ center: p.ll, bearing: h.bearing, zoom: h.zoom, pitch: PITCH });
    },
    [segments, drawHead, showStats, headingAt],
  );
  const scrubEnd = useCallback(() => {
    if (!wasPlaying.current) return;
    wasPlaying.current = false;
    head.current.playing = true;
    setPlaying(true);
  }, []);

  // ---------- opened in place: the way in and out ----------

  /** The layer fades in over the map it was opened from, then grows from that map's box to the whole screen. */
  const reveal = () => {
    const root = rootRef.current;
    if (!root || !inline) return;
    const still = reducedMotion();
    root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: still ? 200 : 260, easing: "ease-out", fill: "forwards" });
    root.animate([{ clipPath: insetOf(inline.from.box) }, { clipPath: insetOf(null) }], { duration: still ? 0 : LAUNCH_GROW, delay: still ? 0 : 200, easing: "cubic-bezier(0.65, 0, 0.35, 1)", fill: "forwards" });
  };

  /** The way out: the camera flies back up to the view it came from, and the layer shrinks back into the map's box
   *  and fades, leaving that map as it was. */
  const leave = useCallback(() => {
    if (!inline || leaving.current) return;
    leaving.current = true;
    head.current.playing = false;
    setPlaying(false);
    ++flyToken.current;
    const root = rootRef.current;
    const map = mapRef.current;
    const back = reducedMotion() ? 0 : LAUNCH_BACK;
    if (map) {
      map.setTerrain(null);
      map.flyTo({ ...inline.from, padding: { top: 0, bottom: 0, left: 0, right: 0 }, duration: back, essential: true });
    }
    if (!root) return inline.onClose();
    root.animate([{ clipPath: insetOf(null) }, { clipPath: insetOf(inline.from.box) }], { duration: back * 0.8, delay: back * 0.2, easing: "cubic-bezier(0.65, 0, 0.35, 1)", fill: "forwards" });
    const fade = root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, delay: back, easing: "ease-in", fill: "forwards" });
    fade.onfinish = () => inline.onClose();
  }, [inline]);

  /** Satellite or Topo underneath: the style.load handler draws the route again. */
  const pickBase = (b: BaseMap) => {
    const map = mapRef.current;
    if (!map || b === baseRef.current) return;
    baseRef.current = b;
    setBase(b);
    storeBase(PLAYBACK_BASE_KEY, b);
    map.setStyle(styleFor(b), configFor(b) as never);
  };

  // ---------- the map ----------
  useEffect(() => {
    if (!hasMapboxToken || !slot.current) return;
    let cancelled = false;
    let raf = 0;
    const nightMarkers: Marker[] = [];
    (async () => {
      const mapboxgl = (await import("mapbox-gl")).default;
      if (cancelled || !slot.current) return;
      // Where it starts: the day asked for (inline, or ?day=N), else Day 1.
      const want = inline ? inline.day : Number(new URLSearchParams(window.location.search).get("day")) || null;
      const start = Math.max(0, segments.findIndex((s) => s.day === want));
      head.current.seg = start;
      setSeg(start);
      const firstBase = storedBase(PLAYBACK_BASE_KEY, PLAYBACK_BASES);
      baseRef.current = firstBase;
      setBase(firstBase);
      const map = new mapboxgl.Map({
        container: slot.current,
        accessToken: MAPBOX_TOKEN,
        style: styleFor(firstBase),
        ...configFor(firstBase),
        // Opened in place: the view of the map it was opened from, to fly down from.
        ...(inline
          ? { center: inline.from.center, zoom: inline.from.zoom, pitch: inline.from.pitch, bearing: inline.from.bearing }
          : { bounds: tour.bounds, fitBoundsOptions: { padding: 60 } }),
        attributionControl: true,
        // On a phone the controls card spans the bottom; the logo fits under it on the left, not stacked on the right.
        logoPosition: window.innerWidth < 640 ? "bottom-left" : "bottom-right",
      });
      mapRef.current = map;
      if (process.env.NODE_ENV === "development") (window as unknown as { __tourMap?: MapboxMap }).__tourMap = map;

      const el = document.createElement("div");
      el.className = "tour-marker";
      markerRef.current = new mapboxgl.Marker({ element: el }).setLngLat(tour.start).addTo(map);

      // Where each night is: a small dot where the day ends, with the night and the stay beside it.
      // The dot's centre sits on the spot (the element is anchored at its left edge, then nudged back by half the dot).
      const nights = tour.nights.map((night) => {
        const pin = document.createElement("div");
        pin.className = "tour-night";
        nightMarkers.push(new mapboxgl.Marker({ element: pin, anchor: "left", offset: [-5, 0] }).setLngLat(night.ll).addTo(map));
        return { night, el: pin };
      });
      setNightEls(nights);


      map.on("style.load", () => {
        map.addSource("mapbox-dem", { type: "raster-dem", url: "mapbox://mapbox.mapbox-terrain-dem-v1", tileSize: 512, maxzoom: 14 });
        map.setTerrain({ source: "mapbox-dem", exaggeration: 1.2 });

        const all = { type: "FeatureCollection", features: segments.map((s) => featureOf(s, lineOf(s))) };
        const empty = { type: "FeatureCollection", features: [] };
        map.addSource("t-route", { type: "geojson", data: all as never });
        map.addSource("t-done", { type: "geojson", data: empty as never });
        map.addSource("t-current", { type: "geojson", data: empty as never });

        // Standard styles put the route above the labels' layer; classic ones (Outdoors) have no slots.
        const top = (BASE_STYLE[baseRef.current as Exclude<BaseMap, "mono">].standard ? { slot: "top" } : {}) as { slot?: string };
        const round = { "line-cap": "round", "line-join": "round" } as const;
        // What's ahead: faded day colours.
        map.addLayer({ id: "t-route-walk", type: "line", source: "t-route", layout: round, paint: { "line-color": ["get", "color"], "line-width": 3.5, "line-opacity": 0.45 }, ...top } as never);
        // Landmarks: named peaks (with their height, in the reader's units), lakes, bays and valleys from
        // Mapbox Streets. The satellite basemap's own points of interest are sparse out here.
        const metric = document.documentElement.dataset.units === "metric";
        if (!map.hasImage("t-peak")) map.addImage("t-peak", peakIcon(), { pixelRatio: 2 });
        map.addSource("t-streets", { type: "vector", url: "mapbox://mapbox.mapbox-streets-v8" });
        const peak = ["==", ["get", "maki"], "mountain"] as never;
        const halo = { "text-color": "#ffffff", "text-halo-color": "rgba(0,0,0,0.75)", "text-halo-width": 1.4 };
        map.addLayer({
          id: "t-peaks",
          type: "symbol",
          source: "t-streets",
          "source-layer": "natural_label",
          filter: peak,
          minzoom: 10,
          layout: {
            "icon-image": "t-peak",
            "icon-anchor": "bottom",
            "text-field": ["case", ["has", metric ? "elevation_m" : "elevation_ft"], ["format", ["get", "name"], {}, "\n", {}, ["concat", ["to-string", ["get", metric ? "elevation_m" : "elevation_ft"]], metric ? " m" : " ft"], { "font-scale": 0.85 }], ["get", "name"]],
            "text-font": ["DIN Pro Medium", "Arial Unicode MS Regular"],
            "text-size": 14,
            "text-anchor": "top",
            "text-offset": [0, 0.2],
            "text-line-height": 1.1,
          },
          paint: halo,
          ...top,
        } as never);
        map.addLayer({
          id: "t-natural",
          type: "symbol",
          source: "t-streets",
          "source-layer": "natural_label",
          filter: ["!=", ["get", "maki"], "mountain"] as never,
          minzoom: 10,
          layout: { "text-field": ["get", "name"], "text-font": ["DIN Pro Italic", "Arial Unicode MS Regular"], "text-size": 13, "text-max-width": 8 },
          paint: { ...halo, "text-color": "#e6f4ff" },
          ...top,
        } as never);

        // Covered: a soft glow, then the solid line, in the day's colour.
        for (const src of ["t-done", "t-current"]) {
          map.addLayer({ id: `${src}-glow`, type: "line", source: src, layout: round, paint: { "line-color": ["get", "color"], "line-width": 12, "line-blur": 6, "line-opacity": 0.55 }, ...top } as never);
          map.addLayer({ id: `${src}-walk`, type: "line", source: src, layout: round, paint: { "line-color": ["get", "color"], "line-width": 5 }, ...top } as never);
        }
        // A new base map: what's been covered is drawn again.
        const h = head.current;
        if (h.finished) drawDone(0, true);
        else {
          drawDone(h.seg);
          drawHead(segments[h.seg], h.km);
        }
      });

      // Dragging, rotating or zooming the map by hand pauses the playback, so the two don't fight.
      for (const ev of ["dragstart", "rotatestart", "pitchstart", "wheel", "touchstart"] as const) {
        map.on(ev, (e) => {
          if ((e as { originalEvent?: Event }).originalEvent && head.current.playing && !head.current.moving) pause();
        });
      }

      map.once("load", () => {
        if (cancelled) return;
        setReady(true);
        if (inline) reveal();
        // Open on the whole hike (or, in place, the explorer's view), then fly down to the start and go.
        setTimeout(() => {
          if (cancelled) return;
          if (!touched.current.any) flyToSeg(start, 0, inline ? 3000 : 4000);
          if (touched.current.paused) return;
          head.current.playing = true;
          setPlaying(true);
        }, 600);
      });

      // ---------- the loop ----------
      let last = performance.now();
      let lastUi = 0;
      const frame = (now: number) => {
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        const h = head.current;
        if (!h.playing || h.moving) return;
        let s = segments[h.seg];
        h.km += (dt * speedRef.current * s.distance.km) / durationOf(s);
        if (h.km >= s.distance.km) {
          if (h.seg === segments.length - 1) {
            h.km = s.distance.km;
            drawHead(s, h.km);
            showStats(s.distance.km, s.ascent.m, s.descent.m);
            finish();
            return;
          }
          // Hold at the end of the segment for a moment, then move on.
          if (!h.holdUntil) {
            h.km = s.distance.km;
            h.holdUntil = now + SEGMENT_PAUSE / speedRef.current;
            drawHead(s, h.km);
            showStats(s.distance.km, s.ascent.m, s.descent.m);
            return;
          }
          if (now < h.holdUntil) return;
          h.holdUntil = 0;
          // On to the next day. They usually join up; if not (a night off the trail), fly across.
          const end = s.line[s.line.length - 1];
          const next = segments[h.seg + 1];
          const gap = Math.hypot((next.line[0][0] - end[0]) * Math.cos((end[1] * Math.PI) / 180), next.line[0][1] - end[1]) * 111;
          if (gap > 0.5) {
            flyToSeg(h.seg + 1, 0, 2000);
            return;
          }
          h.seg += 1;
          h.km = 0;
          s = next;
          setSeg(h.seg);
          drawDone(h.seg);
        }
        const p = drawHead(s, h.km);
        // Ease the heading and zoom toward their targets so the camera turns and pulls back smoothly.
        const target = headingAt(s, h.km);
        const diff = ((target - h.bearing + 540) % 360) - 180;
        h.bearing = (h.bearing + diff * Math.min(1, dt * 1.1) + 360) % 360;
        h.zoom += (WALK_ZOOM - h.zoom) * Math.min(1, dt * 0.8);
        map.jumpTo({ center: p.ll, bearing: h.bearing, zoom: h.zoom, pitch: PITCH });
        if (now - lastUi > 80) {
          lastUi = now;
          showStats(h.km, p.up, p.down);
        }
      };
      raf = requestAnimationFrame(frame);
    })();
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      markerRef.current?.remove();
      nightMarkers.forEach((m) => m.remove());
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // The map is built once; everything it calls is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);


  // ---------- keyboard, and no page scroll behind ----------
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea")) return;
      if (e.key === " " && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        if (head.current.playing) pause();
        else play();
      } else if (e.key === "ArrowRight") step(1);
      else if (e.key === "ArrowLeft") step(-1);
      else if (e.key === "Escape") {
        if (inline) leave();
        else router.push(PAGES.explore);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [pause, play, step, router, inline, leave]);

  // ---------- numbers ----------
  const totalKm = before[seg].km + stats.km;
  // The total shown is rounded (TRIP.totalAscentFt): the running count stops there.
  const totalUp = Math.min(tour.totals.ascent.m, before[seg].up + stats.up);

  if (!hasMapboxToken) {
    return <div className="fixed inset-0 z-[100] grid place-items-center bg-muted text-sm text-muted-foreground">Map needs NEXT_PUBLIC_MAPBOX_TOKEN</div>;
  }

  return (
    <div
      ref={rootRef}
      className={`flyover fixed inset-0 z-[100] text-zinc-950 ${inline ? "bg-transparent" : "bg-zinc-900"}`}
      style={inline ? { opacity: 0, clipPath: insetOf(inline.from.box) } : undefined}
      role="region"
      aria-label={`${tour.title} flyover`}
    >
      {/* Mapbox sets the map element to position: relative, so it fills a positioned wrapper instead. */}
      <div className="absolute inset-0">
        <div ref={slot} className="h-full w-full" />
      </div>
      {nightEls.map(({ night, el }) => createPortal(<NightPin night={night} />, el, `night-${night.night}`))}
      {!ready && !inline && <div className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-white/70">Loading the map…</div>}

      {/* The cards (flyover-cards.tsx): the way back, the route so far, the day and its controls, the finish. */}
      <FlyoverCards
        tour={tour}
        seg={seg}
        stats={stats}
        totalKm={totalKm}
        totalUp={totalUp}
        playing={playing}
        ended={ended}
        onPlay={play}
        onPause={pause}
        onStep={step}
        onJumpDay={(i) => {
          touched.current.any = true;
          flyToSeg(i);
        }}
        speed={speed}
        onSpeed={setSpeed}
        onScrub={scrubTo}
        onScrubStart={scrubStart}
        onScrubEnd={scrubEnd}
        base={base}
        setBase={pickBase}
        back={inline ? { label: inline.day ? `Day ${inline.day}` : "Explorer", onClick: leave } : { label: "Explorer", href: PAGES.explore }}
      />
    </div>
  );
}


/** A small white triangle with a dark edge, for peaks (drawn once at 2× for sharp edges). */
function peakIcon() {
  const size = 24;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  g.beginPath();
  g.moveTo(size / 2, 3);
  g.lineTo(size - 3, size - 4);
  g.lineTo(3, size - 4);
  g.closePath();
  g.fillStyle = "#ffffff";
  g.strokeStyle = "#27272a";
  g.lineWidth = 2.5;
  g.lineJoin = "round";
  g.fill();
  g.stroke();
  return g.getImageData(0, 0, size, size);
}

function NightPin({ night }: { night: TourNight }) {
  return (
    <>
      <span className="tour-night-dot" aria-hidden />
      <span className="tour-night-label">
        <span className="block">
          Night {night.night}
          {night.kind ? ` · ${night.kind}` : ""}
        </span>
        <span className="block font-normal opacity-90">{night.name}</span>
      </span>
    </>
  );
}


