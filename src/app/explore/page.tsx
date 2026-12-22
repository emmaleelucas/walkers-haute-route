import type { Metadata } from "next";
import { MyTrip } from "@/components/explore/my-trip";
import { exploreData } from "@/lib/explore-data";
import { tourData } from "@/lib/playback-tour-data";

export const metadata: Metadata = {
  title: { absolute: "Walker's Haute Route: route explorer" },
  description: "The whole hike on one map: ten days from Chamonix to Zermatt, their distances and climbs, where we sleep, and GPX downloads.",
};

// The route explorer, after the Lofoten site's My trip: the days on the left, opening there, the map on the right,
// and the Flyover opening in place out of the map. The site root redirects here.
export default function Page() {
  return <MyTrip data={exploreData} tour={tourData} />;
}
