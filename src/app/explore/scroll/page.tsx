import type { Metadata } from "next";
import { ScrollExplorer } from "@/components/explore/scroll-explorer";
import { exploreData } from "@/lib/explore-data";

export const metadata: Metadata = {
  title: "The hike, by scroll",
  description: "Ten days on foot from Chamonix to Zermatt, told day by day: scroll, and the map follows along the trail.",
};

export default function Page() {
  return <ScrollExplorer data={exploreData} />;
}
