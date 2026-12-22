/*
 * The base maps under the route, as on the Lofoten site's My trip (Dec 20, 2026): the route explorer offers its own
 * quiet "Mono" look (the default), Satellite and Topo; Playback offers Satellite (its default) and Topo. 3D is only on
 * Satellite and Topo, never on Mono. Each map keeps the reader's pick in the browser, so it's there next time.
 */
import { MAPBOX_TOKEN } from "./mapbox";

export type BaseMap = "mono" | "satellite" | "topo";

export const BASE_LABEL: Record<BaseMap, string> = { mono: "Mono", satellite: "Satellite", topo: "Topo" };

/** The explorer's choices, the first the default. */
export const TRIP_BASES: BaseMap[] = ["mono", "satellite", "topo"];
/** Playback's choices (no Mono), the first the default. */
export const PLAYBACK_BASES: BaseMap[] = ["satellite", "topo"];

/** Mono is drawn from Mapbox Outdoors, stripped and recoloured (restyleSpec). */
export const MONO_SOURCE = "mapbox://styles/mapbox/outdoors-v12";

/** The Mapbox style for a base, on the explorer and in Playback. `standard`: takes Mapbox Standard's config. */
export const BASE_STYLE: Record<Exclude<BaseMap, "mono">, { trip: string; playback: string; standard: boolean }> = {
  // The explorer's satellite is the classic one with place names; Playback keeps Standard Satellite, with its light.
  satellite: { trip: "mapbox://styles/mapbox/satellite-streets-v12", playback: "mapbox://styles/mapbox/standard-satellite", standard: true },
  // Mapbox Outdoors: contours, hill shading, paths and huts.
  topo: { trip: "mapbox://styles/mapbox/outdoors-v12", playback: "mapbox://styles/mapbox/outdoors-v12", standard: false },
};

/** The reader's last pick for a map, if it's one of its choices; else that map's default. */
export function storedBase(key: string, choices: BaseMap[]): BaseMap {
  try {
    const v = window.localStorage.getItem(key) as BaseMap | null;
    if (v && choices.includes(v)) return v;
  } catch {
    // Storage off (private mode and the like): the default.
  }
  return choices[0];
}

export function storeBase(key: string, b: BaseMap) {
  try {
    window.localStorage.setItem(key, b);
  } catch {
    // Not kept, but still shown.
  }
}

export const TRIP_BASE_KEY = "whr:map-base:explore";
export const PLAYBACK_BASE_KEY = "whr:map-base:playback";

// ---- Mono --------------------------------------------------------------------------------------------------------------

/** What Mono is drawn in: Mapbox Outdoors stripped to land, water, relief and contours. Alpine: snow paper, glacier
 *  water, granite shading. */
export const MONO = {
  land: "#f3f1ec",
  water: "#c9dbe6",
  shade: "#4f5964",
  shadeOpacity: 0.14,
  contour: { color: "#b9b3a6", opacity: 0.35 },
  cover: { color: "#e3e6d8", opacity: 0.55 },
};

type StyleLayer = { id: string; type: string; paint?: Record<string, unknown>; layout?: Record<string, unknown> };
type Restyle = { hide: true } | { paint: Record<string, unknown> } | null;

function restyleLayer(layer: StyleLayer): Restyle {
  const id = layer.id;
  const look = MONO;
  const hide = { hide: true } as const;
  if (layer.type === "background") return { paint: { "background-color": look.land } };
  if (layer.type === "symbol") return hide;
  if (/water/.test(id) && layer.type === "fill") return { paint: { "fill-color": look.water } };
  if (/water/.test(id) && layer.type === "line") return { paint: { "line-color": look.water } };
  if (/hillshade/.test(id) && layer.type === "fill")
    return { paint: { "fill-color": look.shade, "fill-opacity": ["match", ["get", "class"], "shadow", look.shadeOpacity, look.shadeOpacity * 0.35] } };
  if (/contour/.test(id) && layer.type === "line") return { paint: { "line-color": look.contour.color, "line-opacity": look.contour.opacity } };
  if (/landcover|landuse|national-park|wetland|pitch|golf|park/.test(id) && layer.type === "fill") return { paint: { "fill-color": look.cover.color, "fill-opacity": look.cover.opacity } };
  if (/^land$|land-structure/.test(id)) return { paint: { [layer.type === "fill" ? "fill-color" : "line-color"]: look.land } };
  return hide;
}

/** Mono, written into the style's JSON before Mapbox gets it (recolouring after it's drawn left it half drawn). */
function restyleSpec<T extends { layers?: unknown[] }>(style: T): T {
  // What Mono doesn't show is left out altogether (most of the style), so there's less to load.
  const layers = ((style.layers ?? []) as StyleLayer[]).flatMap((layer) => {
    const r = restyleLayer(layer);
    if (!r) return [layer];
    if ("hide" in r) return [];
    return [{ ...layer, paint: { ...layer.paint, ...r.paint } }];
  });
  return { ...style, layers };
}

let mono: Promise<object> | null = null;
/** Mono's style, fetched once and recoloured. */
export function monoStyle(): Promise<object> {
  const path = MONO_SOURCE.replace("mapbox://styles/", "");
  mono ??= fetch(`https://api.mapbox.com/styles/v1/${path}?access_token=${MAPBOX_TOKEN}`)
    .then((r) => (r.ok ? (r.json() as Promise<{ layers?: unknown[] }>) : Promise.reject(new Error(String(r.status)))))
    .then(restyleSpec)
    .catch((e) => {
      mono = null;
      throw e;
    });
  return mono;
}

/** A base's style for the explorer: Mono's recoloured JSON, or a Mapbox style URL. */
export async function tripStyle(b: BaseMap): Promise<string | object> {
  return b === "mono" ? monoStyle() : BASE_STYLE[b].trip;
}
