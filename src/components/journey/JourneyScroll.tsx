"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import type { LngLat } from "@/lib/journey";
import { KIND_COLOR } from "./colors";
import { hasMapboxToken } from "./config";
import { StepIcon } from "./StepIcon";
import { createJourneyStore, type ClientStep } from "./store";

// mapbox-gl loads in its own chunk, on the client only.
const JourneyMap = dynamic(() => import("./JourneyMap"), { ssr: false });

/** Where the "reading line" sits: a little below the middle, or just under the map on a phone. */
const readingLine = () => (window.innerWidth < 1024 ? window.innerHeight * 0.44 + 56 : window.innerHeight * 0.55);

/**
 * Pins the map beside the timeline (above it on a phone) and turns the scroll
 * position into { active step, progress through it }. Steps are the
 * [data-step] elements; the reading line sits a little below the middle of
 * the screen, or just under the map on a phone.
 */
export function JourneyScroll({
  steps,
  places,
  children,
}: {
  steps: ClientStep[];
  places: Record<string, { name: string; ll: LngLat; stay?: boolean }>;
  children: React.ReactNode;
}) {
  const [store] = useState(createJourneyStore);
  const [active, setActive] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  const onReady = useCallback(() => setReady(true), []);
  // A click on the map: scroll so the reading line sits just inside the start of that step.
  const onJump = useCallback((index: number) => {
    const el = document.querySelector<HTMLElement>(`[data-step="${index}"]`);
    if (!el) return;
    window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top + 2 - readingLine(), behavior: "instant" });
  }, []);

  useEffect(() => {
    const els = [...document.querySelectorAll<HTMLElement>("[data-step]")];
    let raf = 0;
    let current: Element | null = null;
    const update = () => {
      raf = 0;
      const line = readingLine();
      // The step under the reading line. In the gap between two days, the step
      // above stays active (finished), so the map doesn't jump back out to the
      // whole trip. Only above the first step or below the last does it reset.
      let idx: number | null = null;
      let progress = 0;
      for (const [i, el] of els.entries()) {
        const r = el.getBoundingClientRect();
        if (r.top > line) break;
        if (r.bottom > line) {
          idx = Number(el.dataset.step);
          progress = (line - r.top) / r.height;
          break;
        }
        if (i === els.length - 1) {
          idx = null;
          progress = 0;
        } else {
          idx = Number(el.dataset.step);
          progress = 1;
        }
      }
      store.set({ active: idx, progress });
      setActive(idx);
      if (bar.current) bar.current.style.width = `${Math.round(progress * 100)}%`;
      const el = idx == null ? null : els.find((e) => Number(e.dataset.step) === idx)!;
      el?.style.setProperty("--p", progress.toFixed(4));
      if (el !== current) {
        current?.removeAttribute("data-current");
        el?.setAttribute("data-current", "");
        current = el;
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [store]);

  const step = active == null ? undefined : steps[active];

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,21rem)_minmax(0,1fr)] lg:gap-10 xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
      <div className="sticky top-0 z-20 -mx-4 h-[44vh] bg-[#f6f3ec] px-2 py-2 sm:-mx-6 lg:order-2 lg:top-4 lg:mx-0 lg:h-[calc(100vh-2rem)] lg:p-0">
        <div className="relative isolate h-full overflow-hidden rounded-2xl border-4 border-white bg-zinc-100 shadow-lg">
          {hasMapboxToken ? (
            <div className={`h-full transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}>
              <JourneyMap steps={steps} places={places} store={store} onReady={onReady} onJump={onJump} />
            </div>
          ) : (
            <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-stone-500">
              The map needs NEXT_PUBLIC_MAPBOX_TOKEN in .env.local.
            </p>
          )}

          {/* Current step card */}
          <div className="pointer-events-none absolute inset-x-2 bottom-2 z-[1000] sm:inset-x-3 sm:bottom-3">
            <div className="rounded-xl border border-stone-200 bg-white/95 px-4 py-3 shadow-sm backdrop-blur">
              {step ? (
                <div className="flex items-center gap-3">
                  <StepIcon kind={step.kind} className="size-8 shrink-0" active />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {step.day && <span className="text-stone-500">Day {step.day} · </span>}
                      {step.title}
                    </p>
                    <p className="truncate text-xs text-stone-500 tabular-nums">{step.meta.join(" · ")}</p>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-stone-500">Kansas City → the Alps → Kansas City · scroll to start</p>
              )}
              <div className={`mt-2.5 h-1 overflow-hidden rounded-full bg-stone-200 ${step?.line ? "" : "invisible"}`}>
                <div ref={bar} className="h-full rounded-full" style={{ width: 0, background: step ? KIND_COLOR[step.kind] : undefined }} />
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="lg:order-1">{children}</div>
      <p aria-live="polite" className="sr-only">
        {step ? `Map: ${step.title}` : "Map showing the whole journey"}
      </p>
    </div>
  );
}
