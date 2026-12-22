"use client";
/*
 * Playback in place, after the Lofoten site (Dec 20, 2026): on the explorer the Playback buttons don't go to the
 * Playback page; Playback opens over the page out of the map, starting from the view it shows and flying down into
 * the chase camera (tour-player.tsx's `inline`). Its way back flies out to that view again and leaves the map as it
 * was. /explore/flyover stays for its own address. (Called Playback on the Lofoten site.)
 */
import "@/components/tour/tour.css";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { Tour } from "@/components/tour/model";
import type { FromView } from "@/components/tour/tour-player";
import { PAGES } from "@/lib/paths";
import { mapIn } from "./registry";

const TourPlayer = dynamic(() => import("@/components/tour/tour-player").then((m) => m.TourPlayer), { ssr: false });

/** The view the map in `slot` shows, as seen from the whole screen: the same spot under the same place on screen. */
function viewOf(slot: HTMLElement | null): FromView | null {
  const map = mapIn(slot);
  if (!slot || !map) return null;
  const r = map.getContainer().getBoundingClientRect();
  const W = window.innerWidth,
    H = window.innerHeight;
  // In sight: Playback grows out of the map's box. Scrolled away (a phone, down among a day's cards): it fades in.
  const seen = r.bottom > 40 && r.top < H - 40 && r.width > 0;
  const mid = seen ? map.unproject([W / 2 - r.left, H / 2 - r.top]) : map.getCenter();
  return {
    center: [mid.lng, mid.lat],
    zoom: map.getZoom(),
    bearing: map.getBearing(),
    pitch: map.getPitch(),
    box: seen ? { left: r.left, top: r.top, width: r.width, height: r.height } : null,
  };
}

export function InlinePlayback({ tour }: { tour: Tour }) {
  const [open, setOpen] = useState<{ day: number | null; from: FromView; key: number } | null>(null);

  useEffect(() => {
    // Loaded ahead once the page has settled, so pressing Playback starts at once.
    const idle = window.setTimeout(() => void import("@/components/tour/tour-player"), 2500);
    // A click on a Playback link, before Next's own link handling takes it to the Playback page.
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || a.closest("[role=region]")) return;
      const url = new URL(a.href, window.location.href);
      if (!url.pathname.endsWith(PAGES.flyover)) return;
      const from = viewOf(document.querySelector<HTMLElement>("[data-map-slot]"));
      if (!from) return; // no map drawn yet: the Playback page, as before
      e.preventDefault();
      e.stopPropagation();
      setOpen({ day: Number(url.searchParams.get("day")) || null, from, key: Date.now() });
    };
    window.addEventListener("click", onClick, true);
    return () => {
      window.clearTimeout(idle);
      window.removeEventListener("click", onClick, true);
    };
  }, []);

  if (!open) return null;
  return <TourPlayer key={open.key} tour={tour} inline={{ day: open.day, from: open.from, onClose: () => setOpen(null) }} />;
}
