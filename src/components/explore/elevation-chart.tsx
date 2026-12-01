"use client";

import { useMemo, useRef, useState } from "react";
import { useUnits } from "@/components/units/units-toggle";
import { num } from "@/lib/format";
import type { ProfilePoint } from "./model";

/** Where the low line sits, as a % of the chart's height. */
const BOT = 84;
const TICKS = [0, 0.25, 0.5, 0.75, 1];
/** A halo in the page colour, so the labels stay readable where the profile passes behind them. */
const halo = { textShadow: "0 0 3px var(--background), 0 0 3px var(--background), 0 0 2px var(--background)" };

type Band = { from: number; to: number; color: string; key: string | number };

/**
 * An elevation profile. Hovering (or dragging a finger) along it reports the point under the pointer, so the map can
 * show where that is (Garmin/AllTrails-style). `bands` colour the area under each day; `highlight` dims everything
 * outside a range.
 */
export function ElevationChart({
  points,
  bands,
  highlight,
  height = 96,
  onHover,
  label,
}: {
  points: ProfilePoint[];
  bands?: Band[];
  highlight?: [number, number] | null;
  height?: number;
  onHover?: (p: ProfilePoint | null) => void;
  label: string;
}) {
  const units = useUnits();
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<ProfilePoint | null>(null);
  // Leave ~18px above the high line for its label.
  const top = Math.min(30, (18 / height) * 100);

  const { x0, x1, lo, hi, path, area } = useMemo(() => {
    const x0 = points[0]?.[0] ?? 0;
    const x1 = points.at(-1)?.[0] ?? 1;
    const eles = points.map((p) => p[1]);
    const lo = Math.min(...eles);
    const hi = Math.max(...eles);
    // The high line sits at `top`% with its label above it; the low line at BOT% with its label below it, where the
    // profile can't run into it (much of this route is at sea level).
    const y = (e: number) => BOT - ((e - lo) / (hi - lo || 1)) * (BOT - top);
    const x = (k: number) => ((k - x0) / (x1 - x0 || 1)) * 1000;
    const path = points.map((p, i) => `${i ? "L" : "M"}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(2)}`).join("");
    return { x0, x1, lo, hi, path, area: `${path}L1000,100L0,100Z` };
  }, [points, top]);

  const xOf = (k: number) => ((k - x0) / (x1 - x0 || 1)) * 100;
  const dist = (km: number, d = 1) => (units === "metric" ? `${num(km, d)} km` : `${num(km / 1.609344, d)} mi`);
  const ele = (m: number) => (units === "metric" ? `${num(m)} m` : `${num(m * 3.28084)} ft`);

  function at(clientX: number) {
    const r = ref.current!.getBoundingClientRect();
    const k = x0 + ((clientX - r.left) / r.width) * (x1 - x0);
    let lo = 0;
    let hi2 = points.length - 1;
    while (hi2 - lo > 1) {
      const m = (lo + hi2) >> 1;
      if (points[m][0] < k) lo = m;
      else hi2 = m;
    }
    return Math.abs(points[lo][0] - k) < Math.abs(points[hi2][0] - k) ? points[lo] : points[hi2];
  }

  if (points.length < 2) return null;

  return (
    <figure className="m-0">
      <div
        ref={ref}
        role="img"
        aria-label={`${label}: from ${ele(lo)} to ${ele(hi)}`}
        className="relative cursor-crosshair touch-pan-y"
        style={{ height }}
        onPointerMove={(e) => {
          const p = at(e.clientX);
          setHover(p);
          onHover?.(p);
        }}
        onPointerLeave={() => {
          setHover(null);
          onHover?.(null);
        }}
      >
        {/* Dashed guides behind the profile: high, middle and low lines, and the inner distance ticks. */}
        <div aria-hidden className="pointer-events-none absolute inset-0">
          {[top, (top + BOT) / 2, BOT].map((pct) => (
            <div key={pct} className="absolute inset-x-0 border-t border-dashed border-foreground/15" style={{ top: `${pct}%` }} />
          ))}
          {TICKS.slice(1, -1).map((f) => (
            <div key={f} className="absolute bottom-0 border-l border-dashed border-foreground/15" style={{ left: `${f * 100}%`, top: `${top}%` }} />
          ))}
        </div>
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
          <defs>
            <clipPath id={`clip-${label.replace(/\W/g, "")}`}>
              <path d={area} />
            </clipPath>
          </defs>
          {bands ? (
            <g clipPath={`url(#clip-${label.replace(/\W/g, "")})`}>
              {bands.map((b) => (
                <rect
                  key={b.key}
                  x={xOf(b.from) * 10}
                  width={(xOf(b.to) - xOf(b.from)) * 10}
                  y={0}
                  height={100}
                  fill={b.color}
                  opacity={highlight && (b.to <= highlight[0] || b.from >= highlight[1]) ? 0.12 : 0.45}
                />
              ))}
            </g>
          ) : (
            <path d={area} className="fill-foreground/10" />
          )}
          {highlight && !bands && (
            <>
              <rect x={0} width={xOf(highlight[0]) * 10} y={0} height={100} className="fill-background/70" />
              <rect x={xOf(highlight[1]) * 10} width={1000} y={0} height={100} className="fill-background/70" />
            </>
          )}
          <path d={path} fill="none" className="stroke-foreground/80" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        </svg>
        <span
          aria-hidden
          className="pointer-events-none absolute right-0 text-[11px] leading-none text-muted-foreground tabular-nums"
          style={{ bottom: `calc(${100 - top}% + 4px)`, ...halo }}
        >
          {ele(hi)}
        </span>
        <span
          aria-hidden
          className="pointer-events-none absolute right-0 text-[11px] leading-none text-muted-foreground tabular-nums"
          style={{ top: `calc(${BOT}% + 3px)`, ...halo }}
        >
          {ele(lo)}
        </span>
        {hover && (
          <>
            <div className="pointer-events-none absolute bottom-0 w-px bg-foreground" style={{ left: `${xOf(hover[0])}%`, top: `${top}%` }} />
            <div
              className="pointer-events-none absolute -top-7 z-10 -translate-x-1/2 whitespace-nowrap rounded-md bg-foreground px-1.5 py-0.5 text-[11px] font-medium text-background tabular-nums"
              style={{ left: `clamp(40px, ${xOf(hover[0])}%, calc(100% - 40px))` }}
            >
              {ele(hover[1])} · {dist(hover[0] - x0)}
            </div>
          </>
        )}
      </div>
      <div className="relative mt-1.5 h-3.5 text-[11px] leading-none text-muted-foreground tabular-nums">
        {TICKS.map((f) => (
          <span
            key={f}
            className="absolute"
            style={f === 0 ? { left: 0 } : f === 1 ? { right: 0 } : { left: `${f * 100}%`, transform: "translateX(-50%)" }}
          >
            {dist((x1 - x0) * f, f === 0 ? 0 : 1)}
          </span>
        ))}
      </div>
    </figure>
  );
}
