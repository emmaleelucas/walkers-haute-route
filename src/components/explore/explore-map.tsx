"use client";

import "mapbox-gl/dist/mapbox-gl.css";
import type { GeoJSONSource, Map as MapboxMap, Popup } from "mapbox-gl";
import { Maximize2, Mountain } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { MAPBOX_TOKEN, hasMapboxToken } from "./mapbox";
import { cn } from "@/lib/utils";
import type { ExploreData, LngLat } from "./model";
import { MapTypePicker } from "./map-type-picker";
import { DEFAULT_THEME, type ExploreTheme, type MapType } from "./themes";

// The explorer's map: the whole hike, a colour per day (AllTrails-style), and a dot where each night is.
// Clicking a line picks that day; the panel follows. Hovering an elevation chart moves a dot here.

export type Selection = { day: number | null };
/**
 * A clicked feature's properties. Read loosely: @types/geojson isn't a direct dependency, so on a clean install
 * (Vercel) Mapbox's feature type has no `properties`. Same approach as components/journey/journey-map.tsx.
 */
const propsOf = (f: unknown) => (f as { properties?: Record<string, unknown> } | undefined)?.properties;


export function ExploreMap({
  data,
  selection,
  hoverPoint,
  onSelect,
  padding,
  theme = DEFAULT_THEME,
}: {
  data: ExploreData;
  selection: Selection;
  hoverPoint: LngLat | null;
  onSelect: (s: Selection) => void;
  /** Room taken by the floating panel, so fitted views land beside it. */
  padding: { top: number; right: number; bottom: number; left: number };
  /** The look (themes.ts). Day colours come in with `data`. */
  theme?: ExploreTheme;
}) {
  const slot = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapboxMap | null>(null);
  const [ready, setReady] = useState(false);
  const maps = theme.maps;
  const [basemap, setBasemap] = useState(maps[0].id);
  const [is3d, setIs3d] = useState(false);
  // Handlers set up once read the latest props through these.
  const live = useRef({ onSelect, selection, padding, is3d, basemap });
  useEffect(() => {
    live.current = { onSelect, selection, padding, is3d, basemap };
  });

  // ---------- create the map ----------
  useEffect(() => {
    if (!hasMapboxToken || !slot.current) return;
    let cancelled = false;
    let popup: Popup | undefined;
    (async () => {
      const mapboxgl = (await import("mapbox-gl")).default;
      if (cancelled || !slot.current) return;
      const map = new mapboxgl.Map({
        container: slot.current,
        accessToken: MAPBOX_TOKEN,
        style: maps[0].style,
        ...(maps[0].config ? { config: maps[0].config } : {}),
        bounds: data.bounds,
        fitBoundsOptions: { padding: live.current.padding },
        attributionControl: true,
      });
      mapRef.current = map;
      map.addControl(new mapboxgl.NavigationControl({ visualizePitch: true }), "bottom-right");
      map.addControl(new mapboxgl.ScaleControl({ unit: document.documentElement.dataset.units === "metric" ? "metric" : "imperial" }), "bottom-right");
      if (process.env.NODE_ENV === "development") (window as unknown as { __exploreMap?: MapboxMap }).__exploreMap = map;
      popup = new mapboxgl.Popup({ closeButton: false, closeOnClick: false, offset: 10, className: "explore-popup" });

      const routes = {
        type: "FeatureCollection",
        features: data.days.map((d) => ({
          type: "Feature" as const,
          properties: { day: d.day, color: d.color, title: `${d.from} → ${d.to}` },
          geometry: { type: "LineString" as const, coordinates: d.line },
        })),
      };
      const nightsFc = {
        type: "FeatureCollection",
        features: data.days.map((d) => ({
          type: "Feature" as const,
          properties: { day: d.day, label: `Night ${d.day}: ${d.night.name}` },
          geometry: { type: "Point" as const, coordinates: d.night.ll },
        })),
      };
      const start = data.days[0].line[0];

      // Layers go back on after every style change (standard ⇄ satellite).
      map.on("style.load", () => {
        // Classic styles (Outdoors) have no slots; Standard ones put the route above the labels' layer.
        // The theme's look, with whatever the current basemap overrides (lighter lines on dark maps, etc.).
        const mt: MapType = maps.find((m) => m.id === live.current.basemap) ?? maps[0];
        const look = {
          casing: mt.casing ?? theme.casing,
          night: mt.night ?? theme.night,
          start: mt.start ?? theme.start,
          selHalo: mt.selHalo ?? theme.selHalo,
        };
        const top = (mt.standard ? { slot: "top" } : {}) as { slot?: string };
        map.addSource("x-routes", { type: "geojson", data: routes as never });
        map.addSource("x-nights", { type: "geojson", data: nightsFc as never });
        map.addSource("x-start", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: start } } });
        map.addSource("x-hover", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        map.addSource("mapbox-dem", { type: "raster-dem", url: "mapbox://mapbox.mapbox-terrain-dem-v1", tileSize: 512, maxzoom: 14 });
        const round = { "line-cap": "round", "line-join": "round" } as const;
        map.addLayer({
          id: "x-casing",
          type: "line",
          source: "x-routes",
          ...top,
          layout: round,
          paint: { "line-emissive-strength": 1, "line-color": look.casing, "line-width": theme.casingWidth },
        });
        map.addLayer({
          id: "x-walks",
          type: "line",
          source: "x-routes",
          ...top,
          layout: round,
          paint: { "line-emissive-strength": 1, "line-color": ["get", "color"], "line-width": theme.lineWidth },
        });
        // The selected day, drawn again on top with an outline, so it stands out without hiding the rest.
        const none = ["==", ["get", "day"], -1] as never;
        map.addLayer({
          id: "x-sel-halo",
          type: "line",
          source: "x-routes",
          ...top,
          filter: none,
          layout: round,
          paint: { "line-emissive-strength": 1, "line-color": look.selHalo, "line-width": theme.lineWidth + 7 },
        });
        map.addLayer({
          id: "x-sel",
          type: "line",
          source: "x-routes",
          ...top,
          filter: none,
          layout: round,
          paint: { "line-emissive-strength": 1, "line-color": ["get", "color"], "line-width": theme.lineWidth + 2.5 },
        });
        map.addLayer({
          id: "x-hit",
          type: "line",
          source: "x-routes",
          ...top,
          layout: { "line-cap": "round" },
          paint: { "line-emissive-strength": 1, "line-color": "#000", "line-width": 18, "line-opacity": 0 },
        });
        map.addLayer({
          id: "x-nights",
          type: "circle",
          source: "x-nights",
          ...top,
          paint: { "circle-emissive-strength": 1, "circle-radius": 4.5, "circle-color": look.night.fill, "circle-stroke-color": look.night.stroke, "circle-stroke-width": 1.5 },
        });
        map.addLayer({
          id: "x-start",
          type: "circle",
          source: "x-start",
          ...top,
          paint: { "circle-emissive-strength": 1, "circle-radius": 5, "circle-color": look.start, "circle-stroke-color": look.night.stroke, "circle-stroke-width": 2 },
        });
        map.addLayer({
          id: "x-hover",
          type: "circle",
          source: "x-hover",
          ...top,
          paint: { "circle-emissive-strength": 1, "circle-radius": 7, "circle-color": "#ffffff", "circle-stroke-color": "#18181b", "circle-stroke-width": 3 },
        });
        if (live.current.is3d) map.setTerrain({ source: "mapbox-dem", exaggeration: 1.3 });
        applySelection(map, live.current.selection, theme.lineWidth);
        setReady(true);
      });

      map.on("mousemove", "x-hit", (e) => {
        map.getCanvas().style.cursor = "pointer";
        const p = propsOf(e.features?.[0]) as { day: number; title: string } | undefined;
        if (p) popup!.setLngLat(e.lngLat).setHTML(`<strong>Day ${p.day}</strong><br>${p.title}`).addTo(map);
      });
      map.on("mouseleave", "x-hit", () => {
        map.getCanvas().style.cursor = "";
        popup!.remove();
      });
      map.on("mousemove", "x-nights", (e) => {
        const p = propsOf(e.features?.[0]) as { label: string } | undefined;
        if (p) popup!.setLngLat(e.lngLat).setHTML(p.label).addTo(map);
      });
      map.on("mouseleave", "x-nights", () => popup!.remove());
      map.on("click", "x-hit", (e) => {
        const p = propsOf(e.features?.[0]) as { day: number } | undefined;
        if (!p) return;
        const { selection, onSelect } = live.current;
        onSelect({ day: selection.day === p.day ? null : p.day });
      });
      map.on("click", "x-nights", (e) => {
        const p = propsOf(e.features?.[0]) as { day: number } | undefined;
        if (p) live.current.onSelect({ day: p.day });
      });

    })();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [data, theme, maps]);

  // ---------- selection: dim the rest, fit to what's picked ----------
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    applySelection(map, selection, theme.lineWidth);
    const day = data.days.find((d) => d.day === selection.day);
    map.fitBounds(day ? day.bounds : data.bounds, { padding, maxZoom: 14, duration: 900, pitch: is3d ? 55 : 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refit only when the selection changes, not on resize padding
  }, [selection.day, ready]);

  // ---------- the elevation chart's hover dot ----------
  useEffect(() => {
    const src = mapRef.current?.getSource("x-hover") as GeoJSONSource | undefined;
    src?.setData(
      hoverPoint
        ? { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: hoverPoint } }
        : { type: "FeatureCollection", features: [] },
    );
  }, [hoverPoint, ready]);

  function toggle3d() {
    const map = mapRef.current;
    if (!map) return;
    const next = !is3d;
    setIs3d(next);
    map.setTerrain(next ? { source: "mapbox-dem", exaggeration: 1.3 } : null);
    map.easeTo({ pitch: next ? 60 : 0, bearing: next ? map.getBearing() : 0, duration: 900 });
  }

  function switchBasemap(next: string) {
    const map = mapRef.current;
    const mt = maps.find((m) => m.id === next);
    if (!map || !mt || next === basemap) return;
    setBasemap(next);
    live.current.basemap = next;
    setReady(false);
    map.setStyle(mt.style, (mt.config ? { config: mt.config } : {}) as never);
  }

  if (!hasMapboxToken) {
    return <div className="grid h-full place-items-center bg-muted text-sm text-muted-foreground">Map needs NEXT_PUBLIC_MAPBOX_TOKEN</div>;
  }

  return (
    <div className="relative h-full w-full">
      <div ref={slot} className="h-full w-full" />
      <div className="absolute top-3 right-3 flex flex-col items-end gap-2">
        {maps.length <= 2 ? (
          <div className="flex gap-1 rounded-xl bg-background/95 p-1 shadow-md">
            {maps.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => switchBasemap(m.id)}
                aria-pressed={basemap === m.id}
                className={cn(
                  "rounded-lg px-2.5 py-1.5 text-xs font-medium",
                  basemap === m.id ? "bg-foreground text-background" : "text-foreground/80 hover:bg-muted",
                )}
              >
                {m.name}
              </button>
            ))}
          </div>
        ) : (
          <MapTypePicker maps={maps} value={basemap} onChange={switchBasemap} />
        )}
        <button
          type="button"
          onClick={toggle3d}
          aria-pressed={is3d}
          className={cn(
            "grid size-11 place-items-center rounded-full text-sm font-semibold shadow-md",
            is3d ? "bg-foreground text-background" : "bg-background text-foreground",
          )}
        >
          {is3d ? <Mountain className="size-5" /> : "3D"}
        </button>
        <button
          type="button"
          onClick={() => onSelect({ day: null })}
          aria-label="Show the whole route"
          title="Show the whole route"
          className="grid size-11 place-items-center rounded-full bg-background shadow-md"
        >
          <Maximize2 className="size-4.5" />
        </button>
      </div>
    </div>
  );
}


function applySelection(map: MapboxMap, sel: Selection, w = 4) {
  if (!map.getLayer("x-walks")) return;
  const dayOn = sel.day == null ? true : ["==", ["get", "day"], sel.day];
  // A picked day is redrawn on top with an outline (x-sel); the other days stay readable, just quieter.
  const opacity = sel.day != null ? ["case", dayOn, 1, 0.55] : 1;
  map.setPaintProperty("x-walks", "line-opacity", opacity as never);
  map.setPaintProperty("x-walks", "line-width", w as never);
  map.setPaintProperty("x-casing", "line-opacity", opacity as never);
  const picked = ["==", ["get", "day"], sel.day ?? -1];
  map.setFilter("x-sel", picked as never);
  map.setFilter("x-sel-halo", picked as never);
  const dots = sel.day == null ? 1 : ["case", dayOn, 1, 0.6];
  map.setPaintProperty("x-nights", "circle-opacity", dots as never);
  map.setPaintProperty("x-nights", "circle-stroke-opacity", dots as never);
}

