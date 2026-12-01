/** Public Mapbox token (pk.*), from NEXT_PUBLIC_MAPBOX_TOKEN. Restrict it by URL in the Mapbox account. */
export const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? "";
export const hasMapboxToken = MAPBOX_TOKEN.startsWith("pk.");
