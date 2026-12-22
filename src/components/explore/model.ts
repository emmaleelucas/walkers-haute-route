// The route explorer's data, as the client sees it. Built on the server by lib/explore-data.ts from
// src/data/trip.ts (every number shown) and public/geo/trail.json (the lines and elevation profiles).
// Each trail day is one walk; getting to Chamonix and home from Zermatt aren't part of it.

import type { Lodging } from "@/data/trip";

export type LngLat = [number, number];

/** One point on an elevation profile: [km along the whole hike, metres up, lon, lat]. */
export type ProfilePoint = [number, number, number, number];

export type ExploreDay = {
  day: number;
  date: string;
  from: string;
  to: string;
  color: string;
  distance: { km: number; mi: number };
  ascent: { m: number; ft: number };
  descent: { m: number; ft: number };
  /** The day's highest point: its name and height from src/data/trip.ts, where it is from the GPX (the top of its profile). */
  high: { name?: string; ft: number; m: number; ll: LngLat };
  /** Km along the whole hike where the day starts and ends. */
  span: [number, number];
  /** Where the night is: the stay, and where the day's walking ends (the dot on the map). */
  night: Lodging & { ll: LngLat };
  alltrails?: string;
  line: LngLat[];
  profile: ProfilePoint[];
  bounds: [LngLat, LngLat];
};

export type ExploreData = {
  title: string;
  intro: string;
  startDate: string;
  endDate: string;
  from: string;
  to: string;
  totals: { distance: { km: number; mi: number }; ascent: { m: number; ft: number }; descent: { m: number; ft: number } };
  days: ExploreDay[];
  /** The whole hike's elevation profile. */
  profile: ProfilePoint[];
  bounds: [LngLat, LngLat];
};

/** A trail.json point: [lon, lat, elevation m, metres along that day, day]. */
export type RawPoint = [number, number, number | null, number, number];

/** Booked stays need nothing more; anything else still needs booking. */
export const needsBooking = (status?: string) => !!status && status !== "Booked";
