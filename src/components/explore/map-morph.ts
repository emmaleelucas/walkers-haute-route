"use client";
/*
 * A map's full screen morphs out of its box and back (Dec 17, 2026), as the cards morph into their heads. Scaling a map
 * would stretch it, so the map goes full screen at once, cropped to the box it was in, and the crop grows to the whole
 * window while the map slides from where it sat in the box to the middle. Closing runs the same backwards, and the map
 * only goes back into the page once the crop is back on its box, so it lands where it was.
 *
 *   const { frame, inner, open, close } = useMapMorph(full, setFull);
 *   <div ref={frame} className={full ? "fixed inset-0 …" : "…"}>   the map's box, cropped while it morphs
 *     <div ref={inner} className="absolute inset-0">…map…</div>   what slides
 *
 * The map is brought back to the view it had in its box while it shrinks (its centre and zoom, taken as it opened), so it
 * lands framed as it was, with nothing left to ease into once it's back (Dec 17, 2026: it lagged a second behind).
 * Escape closes it with the morph too. With reduced motion it opens and closes at once.
 */
import { useEffect, useLayoutEffect, useRef } from "react";
import type { Map as MapboxMap } from "mapbox-gl";
import { mapIn } from "./registry";

const OPTS = { duration: 480, easing: "cubic-bezier(0.2, 0.9, 0.25, 1)" } as const;
const RADIUS = 20;

/** The crop that shows only the box r, over the whole window. */
const cropTo = (r: DOMRect) => `inset(${r.top}px ${window.innerWidth - r.right}px ${window.innerHeight - r.bottom}px ${r.left}px round ${RADIUS}px)`;
const WHOLE = "inset(0px 0px 0px 0px round 0px)";
/** How far the box's middle is from the window's: the map slides from there to the middle. */
const offset = (r: DOMRect) => `translate(${r.left + r.width / 2 - window.innerWidth / 2}px, ${r.top + r.height / 2 - window.innerHeight / 2}px)`;
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function useMapMorph(full: boolean, setFull: (full: boolean) => void) {
  const frame = useRef<HTMLDivElement | null>(null);
  const inner = useRef<HTMLDivElement | null>(null);
  // The box the map left, measured as it opens; it comes back to it (the page doesn't scroll under a full-screen map).
  const box = useRef<DOMRect | null>(null);
  const closing = useRef(false);
  // The map's view in its box, taken as it opens.
  const view = useRef<{ center: [number, number]; zoom: number; bearing: number; pitch: number; padding: ReturnType<MapboxMap["getPadding"]> } | null>(null);

  const open = () => {
    box.current = frame.current?.getBoundingClientRect() ?? null;
    const map = mapIn(frame.current);
    const c = map?.getCenter();
    // Its padding too: a map's fit keeps the padding it framed with, so the same centre framed with full screen's
    // padding sat off, and the map jumped to its box's framing once it landed (Dec 17, 2026).
    view.current = map && c ? { center: [c.lng, c.lat], zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch(), padding: map.getPadding() } : null;
    setFull(true);
  };

  const close = () => {
    const r = box.current;
    const f = frame.current;
    const i = inner.current;
    if (closing.current) return;
    if (!r || !f || !i || reduced()) {
      setFull(false);
      return;
    }
    closing.current = true;
    // Full size, the same centre and zoom show, round the window's middle, just what the box showed: and the slide
    // brings the window's middle to the box's.
    const map = mapIn(f);
    if (map && view.current) map.easeTo({ ...view.current, duration: OPTS.duration, easing: (t) => 1 - Math.pow(1 - t, 3) });
    f.animate([{ clipPath: WHOLE }, { clipPath: cropTo(r) }], { ...OPTS, fill: "forwards" });
    const slide = i.animate([{ transform: "none" }, { transform: offset(r) }], { ...OPTS, fill: "forwards" });
    slide.onfinish = () => setFull(false);
  };

  // Opened: the crop grows from the box, the map slides from it to the middle.
  useLayoutEffect(() => {
    const r = box.current;
    if (!full || !r || !frame.current || !inner.current || reduced()) return;
    frame.current.animate([{ clipPath: cropTo(r) }, { clipPath: WHOLE }], OPTS);
    inner.current.animate([{ transform: offset(r) }, { transform: "none" }], OPTS);
  }, [full]);

  // Closed: back in the page, the closing morph's last frame is let go.
  useLayoutEffect(() => {
    if (full) return;
    closing.current = false;
    for (const el of [frame.current, inner.current]) el?.getAnimations().forEach((a) => a.cancel());
  }, [full]);

  // Escape closes with the morph (ahead of the page's own Escape, which would close it at once).
  useEffect(() => {
    if (!full) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      close();
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  });

  return { frame, inner, open, close };
}
