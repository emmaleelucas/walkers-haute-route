"use client";

import "mapbox-gl/dist/mapbox-gl.css";
import type { GeoJSONSource, Map as MapboxMap, Marker } from "mapbox-gl";
import { Pause, Play, SkipBack, SkipForward, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { MAPBOX_TOKEN, hasMapboxToken } from "@/components/explore/mapbox";
import { Distance, Elevation } from "@/components/units/units";
import { PAGES } from "@/lib/paths";
import { bearing, durationOf, sampleAt, type Tour, type TourNight, type TourSegment } from "./model";

// The 3D playback: a chase camera follows a marker along the trail, one day at a time, on satellite imagery with
// terrain. Covered route is drawn bright in its day's colour; what's ahead is faded. Stats count up as it goes.
// It starts on its own and runs to the end; dragging the map pauses it. Ported from the Lofoten Long Crossing site.

const PITCH = 62;
/** How long to hold at the end of each segment, with its full stats showing, before moving on (ms). */
const SEGMENT_PAUSE = 2000;
/** Playback speeds; each scales both the movement and the pause between segments. */
const SPEEDS = [
  { value: 0.5, label: "0.5×", name: "Slow" },
  { value: 1, label: "1×", name: "Normal" },
  { value: 2, label: "2×", name: "Fast" },
] as const;
const WALK_ZOOM = 14.2;
/** How far behind and ahead the camera looks to set its heading, in km. Wider = steadier. */
const LOOK = [0.25, 0.6] as const;

type Stats = { km: number; up: number; down: number };
const FT = 3.28084;
const MI = 1.609344;

const featureOf = (s: TourSegment, coords: [number, number][]) => ({
  type: "Feature" as const,
  properties: { color: s.color },
  geometry: { type: "LineString" as const, coordinates: coords },
});
const lineOf = (s: TourSegment) => s.line.map((p) => [p[0], p[1]] as [number, number]);

export function TourPlayer({ tour }: { tour: Tour }) {
  const router = useRouter();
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
  /** The loop reads the speed from here. */
  const speedRef = useRef(1);
  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);
  /** Each night's map marker element; React fills in its label through a portal. */
  const [nightEls, setNightEls] = useState<{ night: TourNight; el: HTMLElement }[]>([]);

  const segments = tour.segments;
  const current = segments[seg];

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
    setPlaying(false);
    drawDone(0, true);
    (map?.getSource("t-current") as GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features: [] } as never);
    map?.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
    map?.fitBounds(tour.bounds, { padding: 80, pitch: 45, bearing: 0, duration: 3000 });
  }, [drawDone, tour.bounds]);

  // ---------- the map ----------
  useEffect(() => {
    if (!hasMapboxToken || !slot.current) return;
    let cancelled = false;
    let raf = 0;
    const nightMarkers: Marker[] = [];
    (async () => {
      const mapboxgl = (await import("mapbox-gl")).default;
      if (cancelled || !slot.current) return;
      const map = new mapboxgl.Map({
        container: slot.current,
        accessToken: MAPBOX_TOKEN,
        style: "mapbox://styles/mapbox/standard-satellite",
        config: {
          // Landmarks on: peaks, lakes, viewpoints and the like at the densest setting.
          // Road names and fuel stations stay off; they're clutter from up here.
          basemap: {
            lightPreset: "day",
            showPointOfInterestLabels: true,
            densityPointOfInterestLabels: 5,
            fuelingStationModePointOfInterestLabels: "none",
            showTransitLabels: true,
            showRoadLabels: false,
            showPedestrianRoads: false,
          },
        },
        bounds: tour.bounds,
        fitBoundsOptions: { padding: 60 },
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

        const top = { slot: "top" } as { slot?: string };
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
        // Open on the whole hike, then fly down to the start and go.
        setTimeout(() => {
          if (cancelled) return;
          if (!touched.current.any) flyToSeg(0, 0, 4000);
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
      else if (e.key === "Escape") router.push(PAGES.explore);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [pause, play, step, router]);

  // ---------- numbers ----------
  const totalKm = before[seg].km + stats.km;
  const totalUp = before[seg].up + stats.up;
  const progress = current.distance.km > 0 ? Math.min(1, stats.km / current.distance.km) : 0;

  if (!hasMapboxToken) {
    return <div className="fixed inset-0 z-[100] grid place-items-center bg-muted text-sm text-muted-foreground">Map needs NEXT_PUBLIC_MAPBOX_TOKEN</div>;
  }

  return (
    <div className="fixed inset-0 z-[100] bg-zinc-900 text-zinc-950" role="region" aria-label={`${tour.title} playback`}>
      {/* Mapbox sets the map element to position: relative, so it fills a positioned wrapper instead. */}
      <div className="absolute inset-0">
        <div ref={slot} className="h-full w-full" />
      </div>
      {nightEls.map(({ night, el }) => createPortal(<NightPin night={night} />, el, `night-${night.night}`))}
      {!ready && <div className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-white/70">Loading the map…</div>}

      {/* Exit */}
      <Link
        href={PAGES.explore}
        aria-label="Exit playback"
        className="absolute top-4 left-4 grid size-12 place-items-center rounded-full bg-white shadow-lg transition hover:bg-zinc-100 sm:top-6 sm:left-6 sm:size-14"
      >
        <X className="size-6" aria-hidden />
      </Link>

      {/* Stats */}
      <section
        aria-label="Stats"
        className="absolute top-4 right-4 w-[min(19rem,calc(100vw-6rem))] rounded-2xl bg-white/95 px-4 py-3 shadow-lg backdrop-blur sm:top-6 sm:right-6 sm:w-80 sm:px-5 sm:py-4"
      >
        <h2 className="text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">Day {current.day}</h2>
        <dl className="mt-1.5 grid grid-cols-3 gap-2">
            <Stat label="Distance">
              <Distance km={stats.km} mi={stats.km / MI} decimals={1} />
            </Stat>
            <Stat label="Gain">
              <Elevation m={Math.round(stats.up)} ft={Math.round(stats.up * FT)} />
            </Stat>
            <Stat label="Loss">
              <Elevation m={Math.round(stats.down)} ft={Math.round(stats.down * FT)} />
            </Stat>
          </dl>
        <div className="my-3 h-px bg-zinc-200" />
        <h2 className="text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">Total route</h2>
        <dl className="mt-1.5 grid grid-cols-2 gap-2">
          <Stat label="Distance" of={<Distance {...tour.totals.distance} decimals={1} />}>
            <Distance km={totalKm} mi={totalKm / MI} decimals={1} />
          </Stat>
          <Stat label="Elevation" of={<Elevation ft={tour.totals.ascent.ft} m={Math.round(tour.totals.ascent.m)} />}>
            <Elevation m={Math.round(totalUp)} ft={Math.round(totalUp * FT)} />
          </Stat>
        </dl>
      </section>

      {/* Now playing */}
      <section
        aria-label="Playback controls"
        className="absolute right-4 bottom-11 left-4 overflow-hidden rounded-2xl bg-white/95 shadow-lg backdrop-blur sm:right-auto sm:bottom-6 sm:left-6 sm:w-[34rem]"
      >
        <div className="flex items-center gap-3 px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold sm:text-lg">{tour.title}</p>
            <p className="text-sm text-zinc-600" aria-live="polite">
              Day {current.day} · {current.from} → {current.to}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <CtrlButton label="Previous day" onClick={() => step(-1)} disabled={seg === 0}>
              <SkipBack className="size-5 fill-current" aria-hidden />
            </CtrlButton>
            <CtrlButton label={playing ? "Pause" : "Play"} onClick={playing ? pause : play} big>
              {playing ? <Pause className="size-5 fill-current" aria-hidden /> : <Play className="size-5 translate-x-px fill-current" aria-hidden />}
            </CtrlButton>
            <CtrlButton label="Next day" onClick={() => step(1)} disabled={seg === segments.length - 1}>
              <SkipForward className="size-5 fill-current" aria-hidden />
            </CtrlButton>
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-zinc-200 px-4 py-2 sm:px-5">
          <span id="tour-speed" className="text-xs font-medium text-zinc-500">
            Speed
          </span>
          <div role="radiogroup" aria-labelledby="tour-speed" className="flex gap-1 rounded-full bg-zinc-100 p-0.5">
            {SPEEDS.map((o) => (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={speed === o.value}
                title={o.name}
                onClick={() => setSpeed(o.value)}
                className={`rounded-full px-3 py-1 text-xs font-semibold tabular-nums transition ${
                  speed === o.value ? "bg-zinc-950 text-white" : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
        <div className="h-1 bg-zinc-200" aria-hidden>
          <div className="h-full" style={{ width: `${progress * 100}%`, background: current.color }} />
        </div>
      </section>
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

function Stat({ label, children, of }: { label: string; children: ReactNode; of?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="order-2 text-xs text-zinc-500">
        {label}
        {of && (
          <span className="block text-[11px] text-zinc-400">
            of {of}
          </span>
        )}
      </dt>
      <dd className="order-1 text-lg leading-tight font-semibold whitespace-nowrap tabular-nums sm:text-xl">{children}</dd>
    </div>
  );
}

function CtrlButton({ label, onClick, disabled, big, children }: { label: string; onClick: () => void; disabled?: boolean; big?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={
        big
          ? "grid size-12 place-items-center rounded-full bg-zinc-950 text-white transition hover:bg-zinc-800"
          : "grid size-10 place-items-center rounded-full transition hover:bg-zinc-100 disabled:opacity-30 disabled:hover:bg-transparent"
      }
    >
      {children}
    </button>
  );
}
