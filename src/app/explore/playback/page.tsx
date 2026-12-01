import type { Metadata } from "next";
import "@/components/tour/tour.css";
import { TourPlayer } from "@/components/tour/tour-player";
import { tourData } from "@/lib/playback-tour-data";

export const metadata: Metadata = {
  title: "Playback",
  description: "Fly along the whole hike in 3D, day by day, with the distance and climb counting up as you go.",
};

// Full screen, over the site header.
export default function Page() {
  return <TourPlayer tour={tourData} />;
}
