"use client";
/*
 * The elevation profile, after the Lofoten site's ("guide" style, crossing/elevation-chart.tsx, Dec 2026): a line in
 * the route's colour over a soft fill of it, no guides or axis labels; a stretch `highlight`ed (a day under the pointer)
 * filled stronger and drawn bolder; the two ends marked with a dark dot and named underneath; places along the top as
 * plain dots over a dashed line down to the profile; and, under the pointer, a line down the chart and the reading in a
 * pill above it (in its card's title bar). Moving along it reports the point under the pointer, so the map can show
 * where that is.
 */
import { useMemo, useRef, useState } from "react";
import { useUnits } from "@/components/units/units-toggle";
import { num } from "@/lib/format";
import type { ProfilePoint } from "./model";

/** A day's high point: a black dot on the line at `k` km, its name and height beside it. Pointing at it reports it. */
export type ChartPeak = { k: number; name: string; ft: number; m: number; onHover?: (on: boolean) => void };

/** A place marked along the top of the chart, at `k` km. */
export type ChartPin = { k: number; color: string; title: string; onClick?: () => void };

export function ElevationChart({
  points,
  highlight,
  height = 88,
  onHover,
  label,
  ends,
  ink = "var(--lab-accent)",
  pins,
  peak,
}: {
  points: ProfilePoint[];
  /** A stretch to light, [from, to] in km. */
  highlight?: [number, number] | null;
  height?: number;
  onHover?: (p: ProfilePoint | null) => void;
  label: string;
  /** Names for the start and end, marked on the line. */
  ends?: [string, string];
  /** The line's colour. */
  ink?: string;
  pins?: ChartPin[];
  peak?: ChartPeak | null;
}) {
  const units = useUnits();
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<ProfilePoint | null>(null);
  // Room along the top for the pins (or the high point's name); the profile starts under them.
  const top = Math.min(36, ((pins?.length || peak ? 26 : 8) / height) * 100);
  const bot = 94;

  const { x0, x1, lo, hi, path, yAt, area, yStart, yEnd } = useMemo(() => {
    const x0 = points[0]?.[0] ?? 0;
    const x1 = points.at(-1)?.[0] ?? 1;
    const eles = points.map((p) => p[1]);
    const lo = Math.min(...eles);
    const hi = Math.max(...eles);
    const y = (e: number) => bot - ((e - lo) / (hi - lo || 1)) * (bot - top);
    const x = (k: number) => ((k - x0) / (x1 - x0 || 1)) * 1000;
    const path = points.map((p, i) => `${i ? "L" : "M"}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(2)}`).join("");
    /** The profile's height at k, as a % of the chart's height. */
    const yAt = (k: number) => {
      let a = 0,
        b = points.length - 1;
      while (b - a > 1) {
        const m = (a + b) >> 1;
        if (points[m][0] < k) a = m;
        else b = m;
      }
      const pa = points[a],
        pb = points[b];
      const f = pb[0] > pa[0] ? Math.max(0, Math.min(1, (k - pa[0]) / (pb[0] - pa[0]))) : 0;
      return y(pa[1] + (pb[1] - pa[1]) * f);
    };
    return { x0, x1, lo, hi, path, yAt, area: `${path}L1000,100L0,100Z`, yStart: y(points[0]?.[1] ?? lo), yEnd: y(points.at(-1)?.[1] ?? lo) };
  }, [points, top]);

  const xOf = (k: number) => ((k - x0) / (x1 - x0 || 1)) * 100;
  const dist = (km: number) => (units === "metric" ? `${num(km, 1)} km` : `${num(km / 1.609344, 1)} mi`);
  const ele = (m: number) => (units === "metric" ? `${num(m)} m` : `${num(m * 3.28084)} ft`);

  function at(clientX: number) {
    const r = ref.current!.getBoundingClientRect();
    const k = x0 + ((clientX - r.left) / r.width) * (x1 - x0);
    let a = 0;
    let b = points.length - 1;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (points[m][0] < k) a = m;
      else b = m;
    }
    return Math.abs(points[a][0] - k) < Math.abs(points[b][0] - k) ? points[a] : points[b];
  }

  if (points.length < 2) return null;
  const clipId = `clip-${label.replace(/\W/g, "")}`;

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
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
          <path d={area} fill={ink} opacity={0.15} />
          <path d={path} fill="none" stroke={ink} strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
          {/* A stretch lit (a day under the pointer on the page): its area stronger and its line bolder. */}
          {highlight && (
            <>
              <defs>
                <clipPath id={`${clipId}-lit`}>
                  <rect x={xOf(highlight[0]) * 10} width={Math.max(0, xOf(highlight[1]) - xOf(highlight[0])) * 10} y={-10} height={120} />
                </clipPath>
              </defs>
              <g clipPath={`url(#${clipId}-lit)`}>
                <path d={area} fill={ink} opacity={0.22} />
                <path d={path} fill="none" stroke={ink} strokeWidth={3} vectorEffect="non-scaling-stroke" />
              </g>
            </>
          )}
        </svg>
        {/* The ends, each a dark dot on the line. */}
        {ends &&
          (
            [
              [ends[0], 0, yStart],
              [ends[1], 100, yEnd],
            ] as const
          ).map(([name, left, topPct]) => (
            <span key={`${name}-${left}`} aria-hidden className="pointer-events-none absolute" style={{ left: `${left}%`, top: `${topPct}%` }}>
              <span className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#0b0b0c]" />
            </span>
          ))}
        {/* The places, each a button: a dot along the top, its dashed line stopping a little short of the profile. */}
        {pins?.map((p) => (
          <span key={`${p.title}-${p.k}`} className="absolute top-0 bottom-0" style={{ left: `${xOf(p.k)}%` }}>
            <span aria-hidden className="pointer-events-none absolute border-l border-dashed opacity-70" style={{ borderColor: p.color, top: 18, bottom: `calc(${100 - yAt(p.k)}% + 3px)` }} />
            <button
              type="button"
              title={p.title}
              aria-label={p.title}
              onClick={p.onClick}
              onPointerMove={(e) => e.stopPropagation()}
              style={{ top: 9 }}
              className="absolute grid size-6 -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center rounded-full outline-none [&:focus-visible>span]:ring-2 [&:focus-visible>span]:ring-[var(--lab-ink)] [&:hover>span]:scale-125"
            >
              <span className="block size-2.5 rounded-full transition-transform" style={{ background: p.color }} />
            </button>
          </span>
        ))}
        {/* The day's high point: a black dot on the line, its name above it. */}
        {peak && (
          <span
            className="absolute z-[1]"
            style={{ left: `${xOf(peak.k)}%`, top: `${yAt(peak.k)}%` }}
            onPointerEnter={() => peak.onHover?.(true)}
            onPointerLeave={() => peak.onHover?.(false)}
          >
            <span aria-hidden className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#0b0b0c] shadow-sm" />
            {/* Its name and height in a small see-through pill over it: centred, or held in from the chart's ends. */}
            <span
              className="pointer-events-none absolute bottom-[10px] inline-flex items-baseline gap-1 rounded-full bg-white/70 px-2 py-[3px] text-[10.5px] leading-none whitespace-nowrap shadow-[0_1px_3px_rgb(0_0_0/0.12)] ring-1 ring-black/5 backdrop-blur-sm"
              style={xOf(peak.k) > 85 ? { right: -8 } : xOf(peak.k) < 15 ? { left: -8 } : { left: 0, transform: "translateX(-50%)" }}
            >
              <b className="font-semibold text-[var(--lab-ink)]">{peak.name}</b>
              <span className="text-[var(--lab-stone)] tabular-nums">{units === "metric" ? `${num(peak.m)} m` : `${num(peak.ft)} ft`}</span>
            </span>
          </span>
        )}
        {hover && (
          <>
            <div className="pointer-events-none absolute top-0 bottom-0 w-px" style={{ left: `${xOf(hover[0])}%`, background: ink }} />
            {/* Above the chart, in the middle of its card's title bar (clear of the line under it), so it never covers the profile. */}
            <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-[14px] -translate-x-1/2 rounded-full bg-[var(--lab-ink)] px-2.5 py-0.5 text-[11.5px] font-semibold whitespace-nowrap text-white tabular-nums">
              {dist(hover[0] - x0)} · {ele(hover[1])}
            </div>
          </>
        )}
      </div>
      {/* The ends named under the chart's ends. */}
      {ends && (
        <div aria-hidden className="mt-1 flex justify-between gap-3 text-[11px] leading-none font-bold text-[var(--lab-ink)]">
          <span className="truncate">{ends[0]}</span>
          <span className="truncate text-right">{ends[1]}</span>
        </div>
      )}
    </figure>
  );
}
