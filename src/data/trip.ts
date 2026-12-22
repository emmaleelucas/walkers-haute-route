// The hike, day by day. Edit this file to update the site.
// Only the trail itself: getting to Chamonix and home from Zermatt are left out for now.
// Coordinates are where each day ends in data/gpx/whr-2027-full-route.gpx, so the
// night pins sit on the trail. The map draws the real trail from that GPX (npm run geo).

export type LatLng = [number, number];

export type StopKey =
  | "chamonix" | "balme" | "champex" | "montfort" | "prafleuri" | "arolla"
  | "moiry" | "zinal" | "gruben" | "niklaus" | "zermatt";

export const STOPS: Record<StopKey, { name: string; ll: LatLng }> = {
  chamonix: { name: "Chamonix", ll: [45.9237, 6.8694] },
  balme: { name: "Col de Balme", ll: [46.0264, 6.9702] },
  champex: { name: "Champex-Lac", ll: [46.0267, 7.115] },
  montfort: { name: "Cabane du Mont Fort", ll: [46.0828, 7.2798] },
  prafleuri: { name: "Cabane de Prafleuri", ll: [46.074, 7.3793] },
  arolla: { name: "Arolla", ll: [46.0242, 7.4833] },
  moiry: { name: "Cabane de Moiry", ll: [46.0968, 7.5937] },
  zinal: { name: "Zinal", ll: [46.1347, 7.6275] },
  gruben: { name: "Gruben", ll: [46.2092, 7.705] },
  niklaus: { name: "St. Niklaus", ll: [46.175, 7.81] },
  zermatt: { name: "Zermatt", ll: [46.0207, 7.7491] },
};

export type Status = "Booked" | "Still booking" | string;

/** Only two kinds of place to sleep on the trail. */
export type LodgingKind = "Hut" | "Hotel";

/** What we sleep in on the trail (the sheet's "Room type" column). */
export type RoomType = "Dorm" | "Double room";

export interface Lodging {
  name: string;
  kind?: LodgingKind;
  /** Room type from the Bookings & Costs sheet. */
  room?: RoomType;
  meals?: string;
  url?: string;
  status?: Status;
  phone?: string;
  address?: string;
}

export interface HikeDay {
  id: string;
  day: number;
  date: string; // YYYY-MM-DD
  from: StopKey;
  to: StopKey;
  mi: number;
  ascentFt: number;
  descentFt: number;
  /** The day's highest point, from the GPX (named from OpenStreetMap where there's a pass or hut there). */
  high: { name?: string; ft: number };
  stay: Lodging;
  /** Link to the day's AllTrails route (with its GPX). Paste the URL here. */
  alltrails?: string;
}

export const TRIP = {
  name: "Walker's Haute Route",
  from: "Chamonix",
  to: "Zermatt",
  startDate: "2027-08-28",
  endDate: "2027-09-06",
  /** The total climb as shown, rounded (the ten days add up to 40,666 ft). */
  totalAscentFt: 40660,
  intro:
    "Kevin and Emma plan to hike from Chamonix, France, to Zermatt, Switzerland, in 10 days, staying in mountain huts and hotels each night.",
};

export const HIKE_DAYS: HikeDay[] = [
  { id: "d1", day: 1, date: "2027-08-28", from: "chamonix", to: "balme", mi: 9.5, ascentFt: 4190, descentFt: 390, high: { name: "Col de Balme", ft: 7188 }, stay: { name: "Refuge du Col de Balme", kind: "Hut", room: "Dorm", meals: "Half board", url: "https://www.refugeducoldebalme.com/en", status: "Booking opens Apr 1, 2027" } },
  { id: "d2", day: 2, date: "2027-08-29", from: "balme", to: "champex", mi: 12.4, ascentFt: 4475, descentFt: 6860, high: { name: "Fenêtre d'Arpette", ft: 8743 }, stay: { name: "Chalet La Grange", kind: "Hut", room: "Dorm", meals: "Half board", url: "https://www.montourdumontblanc.com/en/refuges/Chalet-la-Grange", status: "Booked", phone: "+41 79 916 49 33", address: "Route du Vallon 4, 1938 Champex-d'en-Haut" } },
  { id: "d3", day: 3, date: "2027-08-30", from: "champex", to: "montfort", mi: 13.7, ascentFt: 6234, descentFt: 2982, high: { name: "Cabane Mont Fort", ft: 7802 }, stay: { name: "Cabane du Mont Fort", kind: "Hut", room: "Dorm", meals: "Half board", url: "https://cabanemontfort.com/", status: "Booked", phone: "+41 77 269 45 27", address: "Tortin, 1936 Bagnes" } },
  { id: "d4", day: 4, date: "2027-08-31", from: "montfort", to: "prafleuri", mi: 9.2, ascentFt: 3638, descentFt: 2966, high: { name: "Col de Prafleuri", ft: 9800 }, stay: { name: "Cabane de Prafleuri", kind: "Hut", room: "Dorm", meals: "Half board", url: "https://www.visit-grande-dixence.ch/en/sleep/prafleuri-hut-968/", status: "Booked", phone: "+41 27 328 43 43" } },
  { id: "d5", day: 5, date: "2027-09-01", from: "prafleuri", to: "arolla", mi: 11.3, ascentFt: 2621, descentFt: 4774, high: { name: "Col de Riedmatten", ft: 9577 }, stay: { name: "Séjour Edelweiss", kind: "Hotel", room: "Double room", meals: "Breakfast available", status: "Booked", phone: "+41 75 423 74 77", address: "Route de l'Evêque 5, 1986 Arolla" } },
  { id: "d6", day: 6, date: "2027-09-02", from: "arolla", to: "moiry", mi: 14.3, ascentFt: 7146, descentFt: 4459, high: { name: "Col de Torrent", ft: 9567 }, stay: { name: "Cabane de Moiry", kind: "Hut", room: "Dorm", meals: "Half board", url: "https://cabane-moiry.ch/", status: "Booking opens Feb 10, 2027" } },
  { id: "d7", day: 7, date: "2027-09-03", from: "moiry", to: "zinal", mi: 7.4, ascentFt: 1942, descentFt: 5715, high: { name: "Corne de Sorebois", ft: 9498 }, stay: { name: "Hotel Alpina, Grimentz", kind: "Hotel", room: "Double room", meals: "Breakfast", status: "Booked", phone: "+41 27 476 16 16", address: "Route de Roua 14, 3961 Grimentz" } },
  { id: "d8", day: 8, date: "2027-09-04", from: "zinal", to: "gruben", mi: 10.6, ascentFt: 4154, descentFt: 3671, high: { name: "Forcletta", ft: 9429 }, stay: { name: "Hotel Schwarzhorn", kind: "Hotel", room: "Double room", meals: "Half board", url: "https://www.hotelschwarzhorn.ch/en/", status: "Booked", phone: "+41 27 932 14 14", address: "3946 Gruben VS" } },
  { id: "d9", day: 9, date: "2027-09-05", from: "gruben", to: "niklaus", mi: 10.5, ascentFt: 3720, descentFt: 6001, high: { name: "Augstbordpass", ft: 9491 }, stay: { name: "Hotel La Reserve", kind: "Hotel", room: "Double room", meals: "Breakfast", status: "Booked", phone: "+41 27 955 22 55", address: "Hauptstrasse, 3924 St. Niklaus" } },
  { id: "d10", day: 10, date: "2027-09-06", from: "niklaus", to: "zermatt", mi: 12.2, ascentFt: 2546, descentFt: 968, high: { ft: 5589 }, stay: { name: "Unique Hotel Post", kind: "Hotel", room: "Double room", meals: "Breakfast", status: "Booked", phone: "+41 27 967 19 31", address: "Bahnhofstrasse 41, 3920 Zermatt" } },
];
