// Itinerary data. Edit this file to update the site.
// Town coordinates are approximate. Hut coordinates are the ends of the days in
// data/gpx/whr-2027-full-route.gpx, so the pins sit on the trail. The journey
// page draws the real trail from that GPX (npm run routes).

export type LatLng = [number, number];

export type StopKey =
  | "kc" | "gva" | "servoz" | "chamonix" | "lavancher" | "balme" | "champex"
  | "montfort" | "prafleuri" | "arolla" | "moiry" | "grimentz" | "zinal"
  | "gruben" | "niklaus" | "zermatt" | "zurich";

export const STOPS: Record<StopKey, { name: string; ll: LatLng }> = {
  kc: { name: "Kansas City", ll: [39.0997, -94.5786] },
  gva: { name: "Geneva", ll: [46.2381, 6.1089] },
  servoz: { name: "Servoz", ll: [45.9306, 6.7667] },
  chamonix: { name: "Chamonix", ll: [45.9237, 6.8694] },
  lavancher: { name: "Le Lavancher", ll: [45.9645, 6.9] },
  balme: { name: "Col de Balme", ll: [46.0264, 6.9702] },
  champex: { name: "Champex-Lac", ll: [46.0267, 7.115] },
  montfort: { name: "Cabane du Mont Fort", ll: [46.0828, 7.2798] },
  prafleuri: { name: "Cabane de Prafleuri", ll: [46.074, 7.3793] },
  arolla: { name: "Arolla", ll: [46.0242, 7.4833] },
  moiry: { name: "Cabane de Moiry", ll: [46.0968, 7.5937] },
  grimentz: { name: "Grimentz", ll: [46.1833, 7.575] },
  zinal: { name: "Zinal", ll: [46.1347, 7.6275] },
  gruben: { name: "Gruben", ll: [46.2092, 7.705] },
  niklaus: { name: "St. Niklaus", ll: [46.175, 7.81] },
  zermatt: { name: "Zermatt", ll: [46.0207, 7.7491] },
  zurich: { name: "Zurich", ll: [47.3769, 8.5417] },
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
  type: "hike";
  id: string;
  day: number;
  date: string; // YYYY-MM-DD
  from: StopKey;
  to: StopKey;
  mi: number;
  ascentFt: number;
  descentFt: number;
  note: string;
  stay: Lodging;
  /** Link to the day's AllTrails route (with its GPX). Paste the URL here. */
  alltrails?: string;
  /** A transfer after the walk, when the night is somewhere else. `time` is a rough travel time, e.g. "~25 min". */
  after?: { mode: "bus"; to: StopKey; time?: string };
  /** A transfer before the walk, when last night was somewhere else. */
  before?: { mode: "bus"; from: StopKey; time?: string };
}

export interface TravelDay {
  type: "travel";
  id: string;
  date: string;
  icon: string;
  title: string;
  detail: string;
  from: StopKey;
  to: StopKey;
  mapped: boolean; // false for transatlantic legs
  /** Rough door-to-door travel time, shown instead of distance, e.g. "~1 h 30 min". */
  time?: string;
  stay?: Lodging;
}

export type ItineraryItem = HikeDay | TravelDay;

export const ITINERARY: ItineraryItem[] = [
  { type: "travel", id: "t-0824", date: "2027-08-24", icon: "✈️", title: "Fly Kansas City → Geneva", detail: "United. Overnight flight.", from: "kc", to: "gva", mapped: false, time: "~13 h" },
  { type: "travel", id: "t-0825", date: "2027-08-25", icon: "🛬", title: "Arrive in Geneva (7:40 AM)", detail: "A slow day to recover from the flight.", from: "gva", to: "gva", mapped: true, stay: { name: "Geneva-area stay", status: "Still booking" } },
  { type: "travel", id: "t-0826", date: "2027-08-26", icon: "🚌", title: "Geneva → Chamonix area", detail: "By public transit. UTMB race week, so lodging is tight.", from: "gva", to: "servoz", mapped: true, time: "~1 h 30 min", stay: { name: "Airbnb in Servoz", status: "Booked", address: "Servoz, Haute-Savoie" } },
  { type: "travel", id: "t-0827", date: "2027-08-27", icon: "🥾", title: "Chamonix pre-hike day", detail: "Final prep and gear check before the start.", from: "servoz", to: "lavancher", mapped: true, stay: { name: "Hôtel Le Jeu de Paume, Le Lavancher", status: "Booked", phone: "+33 4 50 54 03 76", address: "705 Route du Chapeau, Le Lavancher, 74400 Chamonix" } },
  { type: "hike", id: "d1", day: 1, date: "2027-08-28", from: "chamonix", to: "balme", mi: 9.5, ascentFt: 4190, descentFt: 390, note: "The first big climb, and the border crossing into Switzerland.", stay: { name: "Refuge du Col de Balme", kind: "Hut", room: "Dorm", meals: "Half board", url: "https://www.refugeducoldebalme.com/en", status: "Booking opens Apr 1, 2027" } },
  { type: "hike", id: "d2", day: 2, date: "2027-08-29", from: "balme", to: "champex", mi: 12.4, ascentFt: 4475, descentFt: 6860, note: "A long descent into Champex-Lac.", stay: { name: "Chalet La Grange", kind: "Hut", room: "Dorm", meals: "Half board", url: "https://www.montourdumontblanc.com/en/refuges/Chalet-la-Grange", status: "Booked", phone: "+41 79 916 49 33", address: "Route du Vallon 4, 1938 Champex-d'en-Haut" } },
  { type: "hike", id: "d3", day: 3, date: "2027-08-30", from: "champex", to: "montfort", mi: 13.7, ascentFt: 6234, descentFt: 2982, note: "A big climb, ending high above Verbier.", stay: { name: "Cabane du Mont Fort", kind: "Hut", room: "Dorm", meals: "Half board", url: "https://cabanemontfort.com/", status: "Booked", phone: "+41 77 269 45 27", address: "Tortin, 1936 Bagnes" } },
  { type: "hike", id: "d4", day: 4, date: "2027-08-31", from: "montfort", to: "prafleuri", mi: 9.2, ascentFt: 3638, descentFt: 2966, note: "A remote high-mountain hut near the Grande Dixence dam.", stay: { name: "Cabane de Prafleuri", kind: "Hut", room: "Dorm", meals: "Half board", url: "https://www.visit-grande-dixence.ch/en/sleep/prafleuri-hut-968/", status: "Booked", phone: "+41 27 328 43 43" } },
  { type: "hike", id: "d5", day: 5, date: "2027-09-01", from: "prafleuri", to: "arolla", mi: 11.3, ascentFt: 2621, descentFt: 4774, note: "A descent into the Arolla valley.", stay: { name: "Séjour Edelweiss", kind: "Hotel", room: "Double room", meals: "Breakfast available", status: "Booked", phone: "+41 75 423 74 77", address: "Route de l'Evêque 5, 1986 Arolla" } },
  { type: "hike", id: "d6", day: 6, date: "2027-09-02", from: "arolla", to: "moiry", mi: 14.3, ascentFt: 7146, descentFt: 4459, note: "The hardest day, with the most climbing of the trip, ending beside the Moiry glacier.", stay: { name: "Cabane de Moiry", kind: "Hut", room: "Dorm", meals: "Half board", url: "https://cabane-moiry.ch/", status: "Booking opens Feb 10, 2027" } },
  { type: "hike", id: "d7", day: 7, date: "2027-09-03", from: "moiry", to: "zinal", mi: 7.4, ascentFt: 1942, descentFt: 5715, note: "A short day ending in Zinal, then a bus to Grimentz for the night.", after: { mode: "bus", to: "grimentz", time: "~25 min" }, stay: { name: "Hotel Alpina, Grimentz", kind: "Hotel", room: "Double room", meals: "Breakfast", status: "Booked", phone: "+41 27 476 16 16", address: "Route de Roua 14, 3961 Grimentz" } },
  { type: "hike", id: "d8", day: 8, date: "2027-09-04", from: "zinal", to: "gruben", mi: 10.6, ascentFt: 4154, descentFt: 3671, note: "A morning bus back to Zinal, then over the Forcletta pass to the quiet village of Gruben.", before: { mode: "bus", from: "grimentz", time: "~25 min" }, stay: { name: "Hotel Schwarzhorn", kind: "Hotel", room: "Double room", meals: "Half board", url: "https://www.hotelschwarzhorn.ch/en/", status: "Booked", phone: "+41 27 932 14 14", address: "3946 Gruben VS" } },
  { type: "hike", id: "d9", day: 9, date: "2027-09-05", from: "gruben", to: "niklaus", mi: 10.5, ascentFt: 3720, descentFt: 6001, note: "A long descent into the Mattertal valley.", stay: { name: "Hotel La Reserve", kind: "Hotel", room: "Double room", meals: "Breakfast", status: "Booked", phone: "+41 27 955 22 55", address: "Hauptstrasse, 3924 St. Niklaus" } },
  { type: "hike", id: "d10", day: 10, date: "2027-09-06", from: "niklaus", to: "zermatt", mi: 12.2, ascentFt: 2546, descentFt: 968, note: "Finish day, with the Matterhorn in view.", stay: { name: "Unique Hotel Post", kind: "Hotel", room: "Double room", meals: "Breakfast", status: "Booked", phone: "+41 27 967 19 31", address: "Bahnhofstrasse 41, 3920 Zermatt" } },
  { type: "travel", id: "t-0907", date: "2027-09-07", icon: "🚆", title: "Zermatt → Zurich", detail: "Train out of the mountains.", from: "zermatt", to: "zurich", mapped: true, time: "~3 h 15 min", stay: { name: "Easy Hotel, Zurich", status: "Still booking" } },
  { type: "travel", id: "t-0908", date: "2027-09-08", icon: "✈️", title: "Fly Zurich → Kansas City", detail: "United. Home!", from: "zurich", to: "kc", mapped: false, time: "~15 h" },
];

export const HIKE_DAYS = ITINERARY.filter((i): i is HikeDay => i.type === "hike");
