/*
 * The site's Mapbox maps, findable from their box on the page (Dec 17, 2026), so the full-screen morph
 * (components/nav-lab/map-morph.ts) can bring a map back to the view it had in its box while it shrinks into it,
 * whichever of the site's map components drew it.
 */
import type { Map as MapboxMap } from "mapbox-gl";

const MAPS = new WeakMap<HTMLElement, MapboxMap>();

/** Make a map findable from its container. */
export function registerMap(map: MapboxMap) {
  MAPS.set(map.getContainer(), map);
}

/** The map drawn in this element or anywhere inside it (Mapbox marks its container .mapboxgl-map). */
export function mapIn(el: HTMLElement | null): MapboxMap | undefined {
  const box = el?.matches(".mapboxgl-map") ? el : el?.querySelector<HTMLElement>(".mapboxgl-map");
  return box ? MAPS.get(box) : undefined;
}
