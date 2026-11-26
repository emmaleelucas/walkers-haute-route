/** Public Mapbox token (pk.*), from .env.local. Restrict it by URL in your Mapbox account. */
export const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? "";
export const hasMapboxToken = MAPBOX_TOKEN.startsWith("pk.");
