"use client";
/*
 * The Flyover's cards, after the Lofoten site's Playback cards (playback-cards.tsx, Dec 17–20, 2026), in the
 * explorer's look (paper, ink, stone, clay; 20px tiles; large light headings):
 *   - the way back, a pill naming where it goes;
 *   - the route so far, top right, against its totals, with the map type;
 *   - the day being flown, headed as the explorer heads a day ("Day 3" large, its date, where it goes); folded, the day
 *     so far in one line with a straight line to drag along; opened, the day so far as tiles (distance in clay) against
 *     the day's, where we sleep, the day's elevation profile to drag through, and the ten days;
 *   - a card at Zermatt.
 * Lofoten's weather, buses and ferries and overview map have no place here. The engine (camera, line) is tour-player.tsx's.
 */
import { ArrowDownRight, ArrowLeft, ArrowUpRight, BedDouble, ChevronDown, House, Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import Link from "next/link";
import { useId, useMemo, useState, type ReactNode } from "react";
import { BASE_LABEL, PLAYBACK_BASES, type BaseMap } from "@/components/explore/base-maps";
import { Distance, Elevation } from "@/components/units/units";
import { useUnits } from "@/components/units/units-toggle";
import { num } from "@/lib/format";
import type { Tour, TourSegment } from "./model";

const FT = 3.28084;
const MI = 1.609344;
/** The profile's lowest line, in its 0–100 height. */
const BASE = 86;
const CLAY = "var(--lab-accent)";
const INK = "var(--lab-ink)";
const STONE = "var(--lab-stone)";
const CARD = "rounded-[20px] bg-[var(--lab-card)] text-[var(--lab-ink)] shadow-[0_8px_28px_rgb(20_20_18/0.22)]";
const LABEL = "font-sans text-[11px] tracking-[0.06em] uppercase";
export const SPEEDS = [
  { value: 0.5, label: "0.5×", name: "Slow" },
  { value: 1, label: "1×", name: "Normal" },
  { value: 2, label: "2×", name: "Fast" },
] as const;

const dayFmt = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const dateOf = (iso: string) => dayFmt.format(new Date(`${iso}T00:00:00Z`));

type Stats = { km: number; up: number; down: number };

export type FlyoverCardsProps = {
  tour: Tour;
  seg: number;
  stats: Stats;
  totalKm: number;
  totalUp: number;
  playing: boolean;
  ended: boolean;
  onPlay: () => void;
  onPause: () => void;
  onStep: (dir: 1 | -1) => void;
  onJumpDay: (i: number) => void;
  speed: number;
  onSpeed: (v: number) => void;
  /** Dragging through the day: km into it. */
  onScrub: (km: number) => void;
  onScrubStart: () => void;
  onScrubEnd: () => void;
  base: BaseMap;
  setBase: (b: BaseMap) => void;
  /** The way back: its words, and a link or (opened in place) a button. */
  back: { label: string; href?: string; onClick?: () => void };
};

export function FlyoverCards(p: FlyoverCardsProps) {
  const { tour, seg, stats } = p;
  const segments = tour.segments;
  const s = segments[seg];
  const night = tour.nights.find((n) => n.night === s.day);
  // The card starts folded to the day's head, as Lofoten's: the row along its foot opens it. Phones always have it folded.
  const [folded, setFolded] = useState(true);
  const foldClass = `max-sm:hidden ${folded ? "hidden" : ""}`;
  const foldedOnly = folded ? "" : "sm:hidden";

  const backClass = `${CARD} inline-flex h-11 items-center gap-2 rounded-full px-3.5 font-sans text-sm font-medium transition hover:bg-[var(--lab-paper)] sm:px-4`;
  const backInner = (
    <>
      <ArrowLeft className="size-4" aria-hidden />
      <span className="hidden sm:inline">{p.back.label}</span>
    </>
  );

  return (
    <>
      {/* The way back */}
      <div className="absolute top-4 left-4 z-20 sm:top-6 sm:left-6">
        {p.back.href ? (
          <Link href={p.back.href} aria-label={`Back to ${p.back.label}`} className={backClass}>
            {backInner}
          </Link>
        ) : (
          <button type="button" onClick={p.back.onClick} aria-label={`Back to ${p.back.label}`} className={backClass}>
            {backInner}
          </button>
        )}
      </div>

      {/* The route so far. */}
      <div className="absolute top-4 right-4 w-[min(17rem,calc(100vw-5.5rem))] sm:top-6 sm:right-6 sm:w-[22rem]">
        <ProgressCard tour={tour} totalKm={p.totalKm} totalUp={p.totalUp} base={p.base} setBase={p.setBase} />
      </div>

      {/* The end */}
      {p.ended && <FinishCard tour={tour} back={p.back} onAgain={p.onPlay} />}

      {/* Along the bottom, the day being flown. */}
      <div className="absolute right-4 bottom-11 left-4 sm:right-auto sm:bottom-14 sm:left-6 sm:w-[31rem]">
        <section aria-label="Flyover controls" className={`${CARD} w-full overflow-hidden`}>
          <div className="flex items-start gap-3 px-4 pt-3 pb-3 sm:px-5 sm:pt-4 sm:pb-0">
            <div className="min-w-0 flex-1" aria-live="polite">
              {/* As the explorer heads an open day: "Day 3" large and light, the date beside it, where it goes under it. */}
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <h1 className="text-[26px] leading-none font-light tracking-[-0.04em] whitespace-nowrap sm:text-[34px]">Day {s.day}</h1>
                <span className="inline-flex shrink-0 items-center rounded-full bg-[var(--lab-chip)] px-2.5 py-0.5 font-sans text-xs whitespace-nowrap">{dateOf(s.date)}</span>
              </div>
              <p className="mt-1 font-sans text-[15px] leading-snug font-medium text-balance">
                {s.from} → {s.to}
              </p>
              {/* Folded: the day so far in one line under the route. */}
              <p className={`mt-1 flex items-center gap-x-2.5 font-sans text-xs whitespace-nowrap tabular-nums sm:text-[13px] ${foldedOnly}`}>
                <b className="font-semibold" style={{ color: CLAY }}>
                  <Distance km={stats.km} mi={stats.km / MI} decimals={1} />
                </b>
                <span className="inline-flex items-center gap-0.5">
                  <ArrowUpRight className="size-3.5" aria-label="Ascent" />
                  <Elevation m={Math.round(stats.up)} ft={Math.round(stats.up * FT)} />
                </span>
                <span className="inline-flex items-center gap-0.5">
                  <ArrowDownRight className="size-3.5" aria-label="Descent" />
                  <Elevation m={Math.round(stats.down)} ft={Math.round(stats.down * FT)} />
                </span>
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-center gap-1.5">
              <div className="flex items-center">
                <IconButton label="Previous day" onClick={() => p.onStep(-1)} disabled={seg === 0} size="size-9 sm:size-10">
                  <SkipBack className="size-[18px] fill-current" aria-hidden />
                </IconButton>
                <button
                  type="button"
                  aria-label={p.playing ? "Pause" : "Fly"}
                  title={p.playing ? "Pause" : "Fly"}
                  onClick={p.playing ? p.onPause : p.onPlay}
                  className="grid size-11 place-items-center rounded-full text-white transition hover:brightness-110 sm:size-12"
                  style={{ background: CLAY }}
                >
                  {p.playing ? <Pause className="size-5 fill-current" aria-hidden /> : <Play className="size-5 translate-x-px fill-current" aria-hidden />}
                </button>
                <IconButton label="Next day" onClick={() => p.onStep(1)} disabled={seg === segments.length - 1} size="size-9 sm:size-10">
                  <SkipForward className="size-[18px] fill-current" aria-hidden />
                </IconButton>
              </div>
              <SpeedPicker speed={p.speed} onSpeed={p.onSpeed} />
            </div>
          </div>

          {/* Folded: the day as a straight line to drag along. */}
          <Profile line s={s} km={stats.km} shown={foldedOnly} onScrub={p.onScrub} onStart={p.onScrubStart} onEnd={p.onScrubEnd} />
          {/* Opened: the day so far against the day's, where we sleep, its profile, and the ten days. Never on phones. */}
          <div className={foldClass || undefined}>
            <dl className="mt-3 grid grid-cols-3 gap-1.5 px-5">
              <DayTile label="Distance" filled sub={<>of <Distance {...s.distance} decimals={1} /></>}>
                <Distance km={stats.km} mi={stats.km / MI} decimals={1} />
              </DayTile>
              <DayTile label="Ascent" sub={<>of <Elevation {...s.ascent} /></>}>
                <Elevation m={Math.round(stats.up)} ft={Math.round(stats.up * FT)} />
              </DayTile>
              <DayTile label="Descent" sub={<>of <Elevation {...s.descent} /></>}>
                <Elevation m={Math.round(stats.down)} ft={Math.round(stats.down * FT)} />
              </DayTile>
              {night && (
                <div className="col-span-3 flex min-w-0 items-center gap-2 rounded-[14px] bg-[var(--lab-chip)] px-2.5 py-1.5">
                  <dt className="flex min-w-0 items-center gap-1.5 font-sans text-[13px] leading-tight font-medium">
                    <span className="grid size-5 shrink-0 place-items-center rounded-full text-white" style={{ background: CLAY }} aria-hidden>
                      {night.kind === "Hut" ? <House className="size-3" strokeWidth={2.5} /> : <BedDouble className="size-3" strokeWidth={2.5} />}
                    </span>
                    <span className="truncate">Night {night.night}{night.kind ? ` · ${night.kind}` : ""}</span>
                  </dt>
                  <dd className="ml-auto min-w-0 truncate font-sans text-[11px] leading-tight" style={{ color: STONE }}>
                    {night.name}
                  </dd>
                </div>
              )}
            </dl>
            <Profile s={s} km={stats.km} onScrub={p.onScrub} onStart={p.onScrubStart} onEnd={p.onScrubEnd} />
            <DayChips segments={segments} seg={seg} onPick={p.onJumpDay} />
          </div>
          {/* Folds the card down to its head and opens it again. Not on phones, where it's always folded. */}
          <button
            type="button"
            aria-expanded={!folded}
            onClick={() => setFolded(!folded)}
            className={`${folded ? "mt-3" : ""} flex w-full items-center justify-center gap-1.5 border-t border-[var(--lab-chip-2)] py-2 font-sans text-xs font-medium transition hover:bg-[var(--lab-paper)] max-sm:hidden`}
            style={{ color: STONE }}
          >
            {folded ? "Show more details" : "Show less details"}
            <ChevronDown className={`size-3.5 transition ${folded ? "rotate-180" : ""}`} aria-hidden />
          </button>
        </section>
      </div>
    </>
  );
}

/** The route so far: distance and climb against the whole route's, and the map type. */
function ProgressCard({ tour, totalKm, totalUp, base, setBase }: { tour: Tour; totalKm: number; totalUp: number; base: BaseMap; setBase: (b: BaseMap) => void }) {
  return (
    <section aria-label="The route so far" className={`${CARD} px-3.5 py-2.5 sm:px-5 sm:py-4`}>
      <p className={LABEL} style={{ color: STONE }}>
        <span className="sm:hidden">So far</span>
        <span className="hidden sm:inline">The route so far</span>
      </p>
      <dl className="mt-1 grid grid-cols-2 gap-2">
        <div className="min-w-0">
          <dd className="text-lg leading-tight font-light tracking-[-0.02em] whitespace-nowrap tabular-nums sm:text-[28px]">
            <Distance km={totalKm} mi={totalKm / MI} decimals={1} />
          </dd>
          <dt className="font-sans text-[11px] whitespace-nowrap" style={{ color: STONE }}>
            of <Distance {...tour.totals.distance} decimals={1} />
          </dt>
        </div>
        <div className="min-w-0">
          <dd className="inline-flex items-center gap-0.5 text-lg leading-tight font-light tracking-[-0.02em] whitespace-nowrap tabular-nums sm:text-[28px]">
            <ArrowUpRight className="size-4 shrink-0 sm:size-5" aria-label="Climbed" />
            <Elevation m={Math.round(totalUp)} ft={Math.round(totalUp * FT)} />
          </dd>
          <dt className="font-sans text-[11px] whitespace-nowrap" style={{ color: STONE }}>
            of <Elevation ft={tour.totals.ascent.ft} m={Math.round(tour.totals.ascent.m)} />
          </dt>
        </div>
      </dl>
      <div className="mt-2 flex items-center justify-between gap-3 border-t border-[var(--lab-chip-2)] pt-2 font-sans text-xs">
        <span style={{ color: STONE }}>Map type</span>
        <BasePicker base={base} setBase={setBase} />
      </div>
    </section>
  );
}

/**
 * The day's elevation profile, across the card: flown in clay, still to come in the paper's grey. Drag it (a range
 * input underneath) to move through the day; the day's start and end sit under its ends. `line`: the folded card's
 * straight line to drag along instead.
 */
function Profile({ s, km, onScrub, onStart, onEnd, line, shown = "" }: { s: TourSegment; km: number; onScrub: (km: number) => void; onStart: () => void; onEnd: () => void; line?: boolean; shown?: string }) {
  const metric = useUnits() === "metric";
  const uid = useId().replace(/:/g, "");
  const total = s.distance.km;
  const at = total > 0 ? Math.min(100, (km / total) * 100) : 0;
  const { area, path, lo, hi } = useMemo(() => {
    const els = s.profile.map((q) => q[1]);
    const lo = Math.min(...els),
      hi = Math.max(...els);
    const y = (e: number) => BASE - ((e - lo) / (hi - lo || 1)) * (BASE - 8);
    const path = s.profile.map((q, i) => `${i ? "L" : "M"}${((q[0] / (total || 1)) * 1000).toFixed(1)},${y(q[1]).toFixed(2)}`).join("");
    return { path, area: `${path}L1000,${BASE}L0,${BASE}Z`, lo, hi };
  }, [s, total]);
  // The height under the dot.
  const near = s.profile.reduce((b, q) => (Math.abs(q[0] - km) < Math.abs(b[0] - km) ? q : b), s.profile[0]);
  const yDot = BASE - ((near[1] - lo) / (hi - lo || 1)) * (BASE - 8);
  const eleText = metric ? `${num(near[1])} m` : `${num(near[1] * FT)} ft`;
  const input = (
    <input
      type="range"
      min={0}
      max={total}
      step={total / 300}
      value={Math.min(total, km)}
      aria-label={`Position in Day ${s.day}, ${s.from} to ${s.to}`}
      onPointerDown={onStart}
      onPointerUp={onEnd}
      onPointerCancel={onEnd}
      onKeyDown={onStart}
      onKeyUp={onEnd}
      onChange={(e) => onScrub(Number(e.target.value))}
      className="peer absolute inset-0 z-10 h-full w-full cursor-grab opacity-0 active:cursor-grabbing"
    />
  );
  if (line)
    return (
      <div className={`px-4 pb-3.5 sm:px-5 ${shown}`}>
        <div className="relative h-5">
          <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-[var(--lab-chip-2)]" aria-hidden />
          <span className="absolute top-1/2 left-0 h-1 -translate-y-1/2 rounded-full" style={{ width: `${at}%`, background: CLAY }} aria-hidden />
          {input}
          <span className="pointer-events-none absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full shadow ring-[3px] ring-[var(--lab-card)]" style={{ left: `calc(7px + (100% - 14px) * ${at / 100})`, background: CLAY }} aria-hidden />
        </div>
      </div>
    );
  return (
    <div className="px-4 pt-1 pb-3.5 sm:px-5 sm:pt-2 sm:pb-2">
      <div className="group relative h-16">
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
          <defs>
            <clipPath id={`${uid}-done`}>
              <rect x="0" y="-10" width={at * 10} height="120" />
            </clipPath>
          </defs>
          <line x1="0" x2="1000" y1={BASE} y2={BASE} stroke="var(--lab-chip-2)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          <path d={area} fill="var(--lab-chip-2)" opacity="0.7" />
          <path d={path} fill="none" stroke="var(--lab-stone)" strokeOpacity="0.45" strokeWidth="1.25" vectorEffect="non-scaling-stroke" />
          <g clipPath={`url(#${uid}-done)`}>
            <path d={area} fill={CLAY} opacity="0.22" />
            <path d={path} fill="none" stroke={CLAY} strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </g>
        </svg>
        {input}
        {/* Where the flyover is: a line down to the ground, the dot on the profile, and the height beside it. */}
        <span className="pointer-events-none absolute w-px -translate-x-1/2" style={{ left: `${at}%`, top: `${yDot}%`, bottom: `${100 - BASE}%`, background: CLAY, opacity: 0.5 }} aria-hidden />
        <span
          className="pointer-events-none absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-[3px] ring-[var(--lab-card)] transition-transform group-hover:scale-125 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--lab-ink)]"
          style={{ left: `${at}%`, top: `${yDot}%`, background: CLAY }}
          aria-hidden
        />
        <span
          className="pointer-events-none absolute -translate-y-1/2 rounded-full px-1.5 font-sans text-[10px] leading-4 font-medium whitespace-nowrap tabular-nums text-[var(--lab-on-ink)]"
          style={{ ...(at > 55 ? { right: `calc(${100 - at}% + 12px)` } : { left: `calc(${at}% + 12px)` }), top: `max(8px, ${yDot}%)`, background: INK }}
          aria-hidden
        >
          {eleText}
        </span>
      </div>
      <div className="mt-0.5 flex items-center justify-between gap-3 font-sans text-[11px] leading-4" style={{ color: STONE }} aria-hidden>
        <span className="truncate">{s.from}</span>
        <span className="truncate text-right">{s.to}</span>
      </div>
    </div>
  );
}

/** The ten days: the day flying in clay, those done darker than those to come. Pointed at, a day tells its date, ends
 *  and numbers above the row. */
function DayChips({ segments, seg, onPick }: { segments: TourSegment[]; seg: number; onPick: (i: number) => void }) {
  const [peek, setPeek] = useState<number | null>(null);
  const shown = peek === null ? null : segments[peek];
  return (
    <div className="relative border-t border-[var(--lab-chip-2)] px-4 py-2 sm:px-5" onPointerLeave={() => setPeek(null)}>
      {shown && (
        <div
          className="pointer-events-none absolute bottom-[calc(100%-2px)] z-20 w-56 rounded-[14px] px-3 py-2 font-sans text-[var(--lab-on-ink)] shadow-lg"
          style={{ left: `clamp(0.5rem, calc(${((peek! + 0.5) / segments.length) * 100}% - 7rem), calc(100% - 14.5rem))`, background: INK }}
          aria-hidden
        >
          <p className="text-[11px] opacity-70">
            Day {shown.day} · {dateOf(shown.date)}
          </p>
          <p className="text-[13px] leading-snug font-medium">
            {shown.from} → {shown.to}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] tabular-nums opacity-80">
            <Distance {...shown.distance} decimals={1} />
            <span className="inline-flex items-center gap-0.5">
              <ArrowUpRight className="size-3" aria-hidden />
              <Elevation {...shown.ascent} />
            </span>
            <span className="inline-flex items-center gap-0.5">
              <ArrowDownRight className="size-3" aria-hidden />
              <Elevation {...shown.descent} />
            </span>
          </p>
        </div>
      )}
      <div className="flex gap-1" role="group" aria-label="Jump to a day">
        {segments.map((d, i) => {
          const on = i === seg;
          const done = i < seg;
          return (
            <button
              key={d.day}
              type="button"
              onClick={() => onPick(i)}
              onPointerEnter={(e) => e.pointerType === "mouse" && setPeek(i)}
              onFocus={() => setPeek(i)}
              onBlur={() => setPeek(null)}
              aria-current={on ? "step" : undefined}
              aria-label={`Day ${d.day}, ${dateOf(d.date)}: ${d.from} to ${d.to}`}
              className={`grid h-8 min-w-0 flex-1 place-items-center rounded-full font-sans text-xs font-medium tabular-nums transition ${
                on ? "text-white" : done ? "bg-[var(--lab-chip-2)] text-[var(--lab-ink)] hover:brightness-95" : "bg-[var(--lab-chip)] text-[var(--lab-stone)] hover:bg-[var(--lab-chip-2)] hover:text-[var(--lab-ink)]"
              }`}
              style={on ? { background: CLAY } : undefined}
            >
              {d.day}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** At Zermatt: the whole route's numbers, and the ways on. */
function FinishCard({ tour, back, onAgain }: { tour: Tour; back: FlyoverCardsProps["back"]; onAgain: () => void }) {
  const segs = tour.segments;
  const descent = segs.reduce((a, s) => a + s.descent.m, 0);
  const first = segs[0],
    last = segs[segs.length - 1];
  const again = "inline-flex h-9 items-center rounded-full bg-[var(--lab-chip)] px-3.5 font-sans text-sm font-medium transition hover:bg-[var(--lab-chip-2)]";
  return (
    <section aria-label="The end" aria-live="polite" className={`${CARD} absolute top-[7.75rem] right-4 left-4 p-4 sm:top-24 sm:right-auto sm:left-6 sm:w-[24rem] sm:p-5`}>
      <p className={LABEL} style={{ color: STONE }}>
        {first.from} → {last.to} · {dateOf(first.date)} – {dateOf(last.date)}
      </p>
      <p className="mt-0.5 text-[30px] leading-[0.98] font-light tracking-[-0.04em]">The whole route</p>
      <div className="mt-3 grid grid-cols-3 gap-1.5">
        <Figure label="Distance" filled>
          <Distance {...tour.totals.distance} decimals={1} />
        </Figure>
        <Figure label="Ascent">
          <Elevation ft={tour.totals.ascent.ft} m={Math.round(tour.totals.ascent.m)} />
        </Figure>
        <Figure label="Descent">
          <Elevation m={Math.round(descent)} ft={Math.round(descent * FT)} />
        </Figure>
      </div>
      <p className="mt-2 font-sans text-xs" style={{ color: STONE }}>
        {segs.length} days, {tour.nights.length} nights in huts and hotels
      </p>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={onAgain} className="inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 font-sans text-sm font-medium text-white transition hover:brightness-110" style={{ background: CLAY }}>
          <RotateCcw className="size-4" aria-hidden />
          Fly again
        </button>
        {back.href ? (
          <Link href={back.href} className={again}>
            Read the days
          </Link>
        ) : (
          <button type="button" onClick={back.onClick} className={again}>
            Read the days
          </button>
        )}
      </div>
    </section>
  );
}

/** A day tile: its name, the day so far, and the day's whole under it; the distance filled in clay. */
function DayTile({ label, filled, sub, children }: { label: string; filled?: boolean; sub: ReactNode; children: ReactNode }) {
  return (
    <div className={`min-w-0 rounded-[12px] px-2 py-1.5 sm:rounded-[14px] sm:px-2.5 sm:py-2 ${filled ? "text-white" : "bg-[var(--lab-chip)]"}`} style={filled ? { background: CLAY } : undefined}>
      <dt className="font-sans text-[9px] tracking-[0.06em] uppercase sm:text-[10px]" style={filled ? { opacity: 0.85 } : { color: STONE }}>
        {label}
      </dt>
      <dd className="text-[15px] leading-tight font-light tracking-[-0.02em] whitespace-nowrap tabular-nums sm:text-xl">{children}</dd>
      <dd className="truncate font-sans text-[10px] leading-tight whitespace-nowrap tabular-nums sm:text-[11px]" style={filled ? { opacity: 0.85 } : { color: STONE }}>
        {sub}
      </dd>
    </div>
  );
}

function Figure({ label, filled, children }: { label: string; filled?: boolean; children: ReactNode }) {
  return (
    <div className={`min-w-0 rounded-[14px] px-2.5 py-2 ${filled ? "text-white" : "bg-[var(--lab-chip)]"}`} style={filled ? { background: CLAY } : undefined}>
      <p className="font-sans text-[10px] tracking-[0.06em] uppercase" style={filled ? { opacity: 0.85 } : { color: STONE }}>
        {label}
      </p>
      <p className="text-base leading-tight font-light whitespace-nowrap tabular-nums sm:text-lg">{children}</p>
    </div>
  );
}

function IconButton({ label, onClick, disabled, size = "size-7", children }: { label: string; onClick: () => void; disabled?: boolean; size?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={`grid ${size} shrink-0 place-items-center rounded-full text-[var(--lab-ink)] transition hover:bg-[var(--lab-chip)] disabled:opacity-30 disabled:hover:bg-transparent`}
    >
      {children}
    </button>
  );
}

const PICK = "relative rounded-full py-0.5 font-sans text-[11px] leading-4 font-medium transition before:absolute before:inset-x-0 before:-inset-y-1.5 before:content-['']";
const PICK_ON = "bg-[var(--lab-card)] text-[var(--lab-ink)] shadow-sm";
const PICK_OFF = "text-[var(--lab-stone)] hover:text-[var(--lab-ink)]";

/** The base map: Satellite or Topo, as the speed picker looks. */
function BasePicker({ base, setBase }: { base: BaseMap; setBase: (b: BaseMap) => void }) {
  return (
    <div role="radiogroup" aria-label="Map" className="flex gap-0.5 rounded-full bg-[var(--lab-chip)] p-0.5">
      {PLAYBACK_BASES.map((b) => (
        <button key={b} type="button" role="radio" aria-checked={base === b} onClick={() => setBase(b)} className={`${PICK} px-2.5 ${base === b ? PICK_ON : PICK_OFF}`}>
          {BASE_LABEL[b]}
        </button>
      ))}
    </div>
  );
}

function SpeedPicker({ speed, onSpeed }: { speed: number; onSpeed: (v: number) => void }) {
  return (
    <div role="radiogroup" aria-label="Speed" className="flex gap-0.5 rounded-full bg-[var(--lab-chip)] p-0.5">
      {SPEEDS.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={speed === o.value} title={o.name} onClick={() => onSpeed(o.value)} className={`${PICK} px-2 tabular-nums ${speed === o.value ? PICK_ON : PICK_OFF}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
