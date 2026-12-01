import type { CSSProperties } from "react";
import { MAPBOX_TOKEN } from "./mapbox";

// The look of the explorer, the scroll story and their map: the basemaps on offer, the route's colours and the
// panel's colours (set as CSS variables inside the explorer). Adapted from the Lofoten site's "Nordic Mono" for the Alps:
// gentian blue and alpenglow red for alternating days, granite ink on snow-white.

/**
 * One choice in the map's basemap switcher. Anything set here overrides the theme's value while that map is showing,
 * so lines and dots stay readable on dark or photographic maps.
 */
export type MapType = {
  id: string;
  name: string;
  style: string;
  config?: Record<string, Record<string, string | boolean>>;
  /** Mapbox Standard (and Standard Satellite) have slots; classic styles like Outdoors don't. */
  standard: boolean;
  casing?: string;
  night?: { fill: string; stroke: string };
  start?: string;
  /** The outline around the selected day. */
  selHalo?: string;
  /** A small picture of this map, for the map type picker (3:2). */
  preview?: string;
};

export type ExploreTheme = {
  /** One colour per day, repeating: used on the map, the list and the elevation charts. */
  dayColors: string[];
  /** The same for the 3D playback, which is on satellite: brighter, so dark days don't disappear into the forest. */
  playbackDayColors: string[];
  /** The halo under the trail. */
  casing: string;
  casingWidth: number;
  lineWidth: number;
  night: { fill: string; stroke: string };
  start: string;
  selHalo: string;
  /** Colour tokens for the panel, as CSS variables. */
  vars: CSSProperties;
  /** Classes on the route's name. */
  titleClass: string;
  /** Basemaps to choose from; the first is the default. */
  maps: MapType[];
};

/** A small static picture of a Mapbox style over the middle of the route, for the map type picker. */
const preview = (style: string) =>
  `https://api.mapbox.com/styles/v1/mapbox/${style}/static/7.33,46.08,7.7/144x96@2x?access_token=${MAPBOX_TOKEN}&attribution=false&logo=false`;

const standardBase = {
  showPointOfInterestLabels: false,
  showTransitLabels: false,
  showPedestrianRoads: false,
  show3dObjects: false,
  showLandmarkIcons: false,
};

export const ALPINE: ExploreTheme = {
  // Two colours, alternating, so each day stands apart from the next.
  dayColors: ["#1f4e8c", "#c8553d"],
  // Glacier blue instead of gentian on satellite.
  playbackDayColors: ["#4cc3ff", "#c8553d"],
  casing: "#ffffff",
  casingWidth: 6,
  lineWidth: 3.5,
  night: { fill: "#ffffff", stroke: "#1f2328" },
  start: "#1f2328",
  selHalo: "#1f2328",
  vars: {
    "--background": "#fbfaf7",
    "--foreground": "#1f2328",
    "--muted": "#f0eee9",
    "--muted-foreground": "#67676a",
    "--border": "#e2dfd8",
  } as CSSProperties,
  titleClass: "font-sans font-black uppercase tracking-[0.08em] text-xl",
  maps: [
    {
      id: "light",
      name: "Light",
      preview: preview("standard"),
      style: "mapbox://styles/mapbox/standard",
      config: { basemap: { ...standardBase, theme: "faded", lightPreset: "day" } },
      standard: true,
    },
    {
      id: "topo",
      name: "Topo",
      preview: preview("outdoors-v12"),
      style: "mapbox://styles/mapbox/outdoors-v12",
      standard: false,
    },
    {
      id: "satellite",
      name: "Satellite",
      preview: preview("satellite-v9"),
      style: "mapbox://styles/mapbox/standard-satellite",
      config: { basemap: { ...standardBase, lightPreset: "day" } },
      standard: true,
      casing: "#ffffff",
      night: { fill: "#ffffff", stroke: "#1f2328" },
      start: "#ffffff",
      selHalo: "#ffffff",
    },
  ],
};

export const DEFAULT_THEME = ALPINE;
