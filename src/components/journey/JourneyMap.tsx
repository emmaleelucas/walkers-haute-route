"use client";

import "mapbox-gl/dist/mapbox-gl.css";
import mapboxgl, { type GeoJSONSource, type Map as MapboxMap, type Marker } from "mapbox-gl";
import { Backpack, BedDouble, Bus, Footprints, Plane, PlaneLanding, TrainFrontTunnel } from "lucide-react";
import { createElement, useEffect, useRef, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { StopKey } from "@/data/trip";
import { AIRPORTS, type LngLat } from "@/lib/journey";
import { KIND_COLOR, MODE_COLORS } from "./colors";
import { MAPBOX_TOKEN } from "./config";
import type { ClientStep, JourneyStore } from "./store";

// The journey map, styled like the Lofoten Long Crossing journey map: Mapbox
// Standard in its monochrome theme on a globe, one accent colour, and a marker
// that travels along every flight, bus, train and walk as you scroll. All
// lines are drawn up front (faint), the part you've covered is solid, and the
// current leg fills in with your scroll position.
//
// Two highlights: the current segment is a thin accent line, and the thick
// solid accent line and dot show exactly where you are in it.
// You can drag and zoom the map at any time. Once you do, the camera stays put
// while you scroll within that step (the highlights still follow); it picks
// the route back up at the next step, or when you press "Back to route" or
// click a line, which jumps the page to the start of that segment.

const LEGEND = [
  { label: "Hike", color: MODE_COLORS.walk, dash: false },
  { label: "Train / Bus", color: MODE_COLORS.ground, dash: true },
  { label: "Flight", color: MODE_COLORS.flight, dash: true },
  { label: "Stay", color: MODE_COLORS.stay, dot: true },
];
const HIT_WIDTH = 16;

/** Cumulative lengths so a 0–1 progress can be turned into a point and a partial line. */
function measure(line: LngLat[]) {
  const k = Math.cos((46 * Math.PI) / 180);
  const cum = [0];
  for (let i = 1; i < line.length; i++) {
    cum.push(cum[i - 1] + Math.hypot((line[i][0] - line[i - 1][0]) * k, line[i][1] - line[i - 1][1]));
  }
  return cum;
}

function slice(line: LngLat[], cum: number[], t: number): { part: LngLat[]; head: LngLat } {
  const total = cum.at(-1) || 1;
  const target = Math.max(0, Math.min(1, t)) * total;
  let i = 1;
  while (i < cum.length && cum[i] < target) i++;
  if (i >= line.length) return { part: line, head: line.at(-1)! };
  const f = (target - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
  const head: LngLat = [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * f, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * f];
  return { part: [...line.slice(0, i), head], head };
}

/** The moving dot shows how you're travelling right now (the same icons as the timeline). */
const KIND_ICONS: Record<ClientStep["kind"], typeof Plane> = {
  flight: Plane,
  arrive: PlaneLanding,
  bus: Bus,
  train: TrainFrontTunnel,
  prep: Backpack,
  walk: Footprints,
  night: BedDouble,
};
const kindSvg = Object.fromEntries(
  Object.entries(KIND_ICONS).map(([k, Icon]) => [k, renderToStaticMarkup(createElement(Icon, { size: 11, strokeWidth: 2.5 }))]),
) as Record<ClientStep["kind"], string>;

/** A line feature's id (its step index). Read loosely: some @types/geojson versions don't declare `id` on Mapbox features. */
const featureId = (f: unknown) => Number((f as { id?: unknown } | undefined)?.id);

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

export default function JourneyMap({
  steps,
  places,
  store,
  onReady,
  onJump,
}: {
  steps: ClientStep[];
  places: Record<string, { name: string; ll: LngLat; stay?: boolean }>;
  store: JourneyStore;
  onReady?: () => void;
  /** Someone clicked a line: show the start of step `index`. */
  onJump?: (index: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const recenter = useRef<() => void>(() => {});
  const [moved, setMoved] = useState(false);

  useEffect(() => {
    if (!box.current) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cums = steps.map((s) => (s.line ? measure(s.line) : undefined));
    const everything = bboxOf(Object.values(places).map((p) => p.ll));

    const map = new mapboxgl.Map({
      container: box.current,
      accessToken: MAPBOX_TOKEN,
      style: "mapbox://styles/mapbox/standard",
      config: {
        basemap: {
          theme: "monochrome",
          lightPreset: "day",
          // The trip's own pins name the places; the basemap's labels would compete with them.
          showPlaceLabels: false,
          showPointOfInterestLabels: false,
          showTransitLabels: false,
          showPedestrianRoads: false,
          showRoadLabels: false,
          show3dObjects: false,
          showLandmarkIcons: false,
        },
      },
      projection: "globe",
      bounds: everything,
      fitBoundsOptions: { padding: 48 },
      // Scrolling always scrolls the page. Zoom with a pinch or ⌘/Ctrl + scroll; drag to pan
      // (two fingers on a phone, so one finger still scrolls the page).
      cooperativeGestures: true,
      dragRotate: false,
      pitchWithRotate: false,
    });
    map.touchZoomRotate.disableRotation();
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), "top-right");
    if (process.env.NODE_ENV === "development") (window as unknown as { __journeyMap?: MapboxMap }).__journeyMap = map;
    map.getCanvas().setAttribute("aria-label", "Map of the whole journey. It follows the step you're reading; drag to look around.");

    const pins = new Map<string, Marker>();
    /** The moving dot: a marker so it can carry the travel icon. */
    const headEl = document.createElement("div");
    headEl.className = "jm-head";
    headEl.setAttribute("aria-hidden", "true");
    const headMarker = new mapboxgl.Marker({ element: headEl });
    let headKind: string | undefined;
    const showHead = (at: LngLat | undefined, kind?: ClientStep["kind"]) => {
      if (!at || !kind) return void headMarker.remove();
      if (kind !== headKind) {
        headEl.innerHTML = kindSvg[(headKind = kind)];
        headEl.style.background = KIND_COLOR[kind];
        if (map.getLayer("jm-progress")) map.setPaintProperty("jm-progress", "line-color", KIND_COLOR[kind]);
      }
      headMarker.setLngLat(at);
      if (!headMarker.getElement().isConnected) headMarker.addTo(map);
    };
    let ready = false;
    /** False once you've moved the map yourself: then scrolling doesn't move the camera. */
    let follow = true;

    /**
     * Click a place: jump to your night there, else another step at that place, the one nearest where you are now.
     * The current segment is skipped, so clicking either end of it moves you on (or back) instead of nowhere; without a
     * night there, only neighbouring steps count, so Kansas City on the flight out doesn't leap to the flight home.
     */
    const jumpToPlace = (key: string) => {
      const at = steps.flatMap((s, i) => (s.pins.includes(key as StopKey) ? [i] : []));
      if (!at.length) return;
      const now = store.get().active ?? 0;
      const others = at.filter((i) => i !== now && (steps[i].kind === "night" || Math.abs(i - now) <= 2));
      const nights = others.filter((i) => steps[i].kind === "night");
      const pool = steps[now]?.kind === "night" && at.includes(now) ? [now] : nights.length ? nights : others.length ? others : at;
      const id = pool.reduce((a, b) => (Math.abs(b - now) < Math.abs(a - now) ? b : a));
      follow = true;
      setMoved(false);
      onJump?.(id);
    };

    map.on("style.load", () => {
      map.setFog({ color: "#ffffff", "high-color": "#e4e4e7", "space-color": "#f4f4f5", "horizon-blend": 0.06, "star-intensity": 0 });

      map.addSource("jm-lines", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: steps.flatMap((s, i) =>
            s.line ? [{ type: "Feature" as const, id: i, properties: { kind: s.kind }, geometry: { type: "LineString" as const, coordinates: s.line } }] : [],
          ),
        },
      });
      const state = (done: number, current: number, future: number) =>
        ["match", ["coalesce", ["feature-state", "s"], "future"], "done", done, "current", current, future] as unknown as number;
      const hover = (on: unknown, off: unknown) => ["case", ["boolean", ["feature-state", "hover"], false], on, off];
      const lineLayer = (id: string, kinds: string[], width: number, dash?: number[]) =>
        map.addLayer({
          id,
          type: "line",
          source: "jm-lines",
          slot: "top",
          filter: ["in", ["get", "kind"], ["literal", kinds]],
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": KIND_COLOR[kinds[0] as ClientStep["kind"]],
            "line-width": hover(width + 1.5, state(width, width + 0.6, width)) as unknown as number,
            "line-opacity": hover(1, state(0.55, 0.95, 0.55)) as unknown as number,
            ...(dash ? { "line-dasharray": dash } : {}),
          },
        });
      lineLayer("jm-flights", ["flight"], 1.8, [2, 2]);
      lineLayer("jm-trains", ["train"], 2.2, [3, 1.5]);
      lineLayer("jm-roads", ["bus", "prep"], 2, [1, 1.2]);
      lineLayer("jm-walks", ["walk"], 2.6);
      // Invisible, wide copies of every line, so they're easy to hover and click.
      map.addLayer({
        id: "jm-hit",
        type: "line",
        source: "jm-lines",
        slot: "top",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#000", "line-width": HIT_WIDTH, "line-opacity": 0 },
      });

      map.addSource("jm-progress", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({
        id: "jm-progress",
        type: "line",
        source: "jm-progress",
        slot: "top",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": headKind ? KIND_COLOR[headKind as ClientStep["kind"]] : MODE_COLORS.walk, "line-width": 4 },
      });
      map.addSource("jm-head", { type: "geojson", data: { type: "FeatureCollection", features: [] } });

      for (const [key, p] of Object.entries(places)) {
        const el = document.createElement("div");
        el.className = p.stay ? "jm-pin is-stay" : "jm-pin";
        el.style.setProperty("--stay", MODE_COLORS.stay);
        el.innerHTML = `<div class="jm-pin-in"><span class="jm-pin-dot"></span><span class="jm-pin-label"></span></div>`;
        el.querySelector(".jm-pin-label")!.textContent = p.name.replace(/^(Cabane|Refuge) (du |de |de la )?/, "");
        el.querySelector(".jm-pin-in")!.addEventListener("click", (e) => {
          e.stopPropagation();
          jumpToPlace(key);
        });
        pins.set(key, new mapboxgl.Marker({ element: el, anchor: "top-left" }).setLngLat(p.ll).addTo(map));
      }
    });

    // Hover a line for its name; click it to jump there.
    const tip = new mapboxgl.Popup({ closeButton: false, closeOnClick: false, offset: 10, className: "jm-tip" });
    let hovered: number | null = null;
    const setHover = (id: number | null) => {
      if (hovered != null) map.setFeatureState({ source: "jm-lines", id: hovered }, { hover: false });
      hovered = id;
      if (id != null) map.setFeatureState({ source: "jm-lines", id }, { hover: true });
    };
    map.on("mousemove", "jm-hit", (e) => {
      const id = featureId(e.features?.[0]);
      if (Number.isNaN(id)) return;
      if (id !== hovered) setHover(id);
      const s = steps[id];
      map.getCanvas().style.cursor = "pointer";
      tip.setLngLat(e.lngLat).setText(`${s.day ? `Day ${s.day} · ` : ""}${s.title}`).addTo(map);
    });
    map.on("mouseleave", "jm-hit", () => {
      setHover(null);
      map.getCanvas().style.cursor = "";
      tip.remove();
    });
    map.on("click", "jm-hit", (e) => {
      // Of the lines under the pointer, prefer the one nearest in the trip to where you are now.
      const ids = [...new Set((e.features ?? []).map(featureId).filter((n) => !Number.isNaN(n)))];
      if (!ids.length) return;
      const now = store.get().active ?? 0;
      const id = ids.reduce((a, b) => (Math.abs(b - now) < Math.abs(a - now) ? b : a));
      tip.remove();
      setHover(null);
      follow = true;
      setMoved(false);
      onJump?.(id);
    });

    // Once you move the map yourself, offer a way back.
    const userMoved = (e: object) => {
      const oe = "originalEvent" in e ? (e.originalEvent as Event | undefined) : undefined;
      // A plain wheel is the page scrolling past; only ⌘/Ctrl + wheel (or a pinch) zooms the map.
      if (oe instanceof WheelEvent && !oe.ctrlKey && !oe.metaKey) return;
      if (oe) {
        follow = false;
        setMoved(true);
      }
    };
    map.on("dragstart", userMoved);
    map.on("zoomstart", userMoved);
    // Wheel zooms report no originalEvent on zoomstart, so catch the wheel itself (pinches arrive as Ctrl + wheel).
    map.on("wheel", userMoved);

    map.once("idle", () => {
      ready = true;
      apply(store.get(), true);
      onReady?.();
    });

    let lastActive: number | null | undefined;

    function apply({ active, progress }: { active: number | null; progress: number }, force = false) {
      if (!ready) return;
      const changed = force || active !== lastActive;
      const step = active == null ? undefined : steps[active];

      // Progress line and the moving marker.
      const progressSrc = map.getSource("jm-progress") as GeoJSONSource;
      const headSrc = map.getSource("jm-head") as GeoJSONSource;
      if (step?.line && active != null) {
        const { part, head } = slice(step.line, cums[active]!, progress);
        progressSrc.setData({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: part } });
        headSrc.setData({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: head } });
        showHead(head, step.kind);
      } else if (step?.point) {
        progressSrc.setData({ type: "FeatureCollection", features: [] });
        headSrc.setData({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: step.point } });
        showHead(step.point, step.kind);
      } else {
        progressSrc.setData({ type: "FeatureCollection", features: [] });
        headSrc.setData({ type: "FeatureCollection", features: [] });
        showHead(undefined);
      }
      if (!changed) return;
      lastActive = active;
      // A new step: pick the route back up, even if you'd wandered off.
      follow = true;
      setMoved(false);

      steps.forEach((s, i) => {
        if (!s.line) return;
        map.setFeatureState({ source: "jm-lines", id: i }, { s: active == null ? "done" : i < active ? "done" : i === active ? "current" : "future" });
      });

      // Pins: every place on the trip, behind you and ahead. Zoomed out (overview, flights), only airports, so the Alps don't pile up.
      const wide = active == null || step?.kind === "flight";
      const now = new Set<string>(step?.pins ?? []);
      for (const [key, m] of pins) {
        const airport = AIRPORTS.has(key as StopKey);
        // Geneva and Zurich overlap at world zoom: the overview pins the way out, each flight its own airports.
        const fits = wide ? airport && (step ? now.has(key) : key !== "zurich") : !airport || now.has(key);
        const el = m.getElement();
        el.classList.toggle("is-on", fits);
        el.classList.toggle("is-now", now.has(key));
        if (step) el.style.setProperty("--now", KIND_COLOR[step.kind]);
      }

      // Camera, unless you're looking around yourself.
      if (!follow) return;
      const w = box.current?.clientWidth ?? 600;
      const pad = w < 500 ? { top: 40, bottom: 110, left: 30, right: 30 } : { top: 70, bottom: 150, left: 70, right: 70 };
      const duration = reduce ? 0 : 1800;
      if (!step) map.fitBounds(everything, { padding: pad, duration, essential: false });
      else if (step.line) map.fitBounds(bboxOf(step.line), { padding: pad, maxZoom: step.kind === "walk" ? 13 : 11, duration, essential: false });
      else if (step.point) map.flyTo({ center: step.point, zoom: step.kind === "arrive" ? 9.5 : 12, padding: pad, duration, essential: false });
    }

    const unsubscribe = store.subscribe((s) => apply(s));
    recenter.current = () => {
      follow = true;
      setMoved(false);
      apply(store.get(), true);
    };
    return () => {
      unsubscribe();
      map.remove();
    };
  }, [steps, places, store, onReady, onJump]);

  return (
    <div className="relative h-full w-full">
      <div ref={box} className="h-full w-full" />
      {moved && (
        <button
          type="button"
          onClick={() => recenter.current()}
          className="absolute top-12 left-2.5 z-10 rounded-full border border-stone-200 bg-white/95 px-3 py-1.5 text-xs font-medium text-stone-700 shadow-sm backdrop-blur hover:bg-white"
        >
          Back to route
        </button>
      )}
      <ul className="pointer-events-none absolute top-2.5 left-2.5 z-10 flex max-w-[calc(100%-4rem)] flex-wrap gap-x-3 gap-y-1 rounded-lg border border-stone-200 bg-white/90 px-2.5 py-1.5 text-[11px] font-medium text-stone-600 shadow-sm backdrop-blur">
        {LEGEND.map((m) => (
          <li key={m.label} className="flex items-center gap-1.5">
            <svg width="18" height="10" aria-hidden="true">
              {"dot" in m ? (
                <circle cx="9" cy="5" r="3.5" fill="#fff" stroke={m.color} strokeWidth="2" />
              ) : (
                <line x1="2" y1="5" x2="16" y2="5" stroke={m.color} strokeWidth="2.5" strokeLinecap="round" strokeDasharray={m.dash ? "3 3" : undefined} />
              )}
            </svg>
            {m.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
