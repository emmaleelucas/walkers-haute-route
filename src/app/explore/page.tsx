import type { Metadata } from "next";
import { Explorer } from "@/components/explore/explorer";
import { exploreData } from "@/lib/explore-data";

export const metadata: Metadata = {
  title: { absolute: "Walker's Haute Route: route explorer" },
  description: "The whole hike on one map: ten days from Chamonix to Zermatt, their distances and climbs, where we sleep, and GPX downloads.",
};

// The route explorer: the whole hike on one map, day by day. The site root redirects here.
export default function Page() {
  return <Explorer data={exploreData} />;
}
