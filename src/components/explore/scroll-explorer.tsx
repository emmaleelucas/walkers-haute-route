"use client";

import { ArrowDown, ArrowUp, Hotel, Map as MapIcon, Play, Tent } from "lucide-react";
import Link from "next/link";
import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Distance, Elevation } from "@/components/units/units";
import { PAGES } from "@/lib/paths";
import { cn } from "@/lib/utils";
import { ElevationChart } from "./elevation-chart";
import { ExploreMap, type Selection } from "./explore-map";
import { DayLinks, DayStatsLine, GpxMenu, HighPoint, rangeFmt, shortDay, Stat, StayCard, usePanelPadding, useThemedData } from "./explorer";
import type { ExploreData, ExploreDay, LngLat, ProfilePoint } from "./model";
import { DEFAULT_THEME, type ExploreTheme } from "./themes";

// The scroll version of the route explorer: the hike told as a story. The same floating panel and full map as the
// explorer, but you read down the panel and the map follows, day by day and night by night, with a dot travelling
// along the trail as you scroll. Ported from the Lofoten Long Crossing site's /explore/scroll.

/** One stop in the story: a day's walk, or the night at the end of it. */
type Step = {
  i: number;
  day: ExploreDay;
  kind: "walk" | "night";
  /** Km along the hike at this step's start and end (nights don't move it). */
  km: [number, number];
};

function buildSteps(days: ExploreDay[]): Step[] {
  return days.flatMap((d, n) => [
    { i: n * 2, day: d, kind: "walk" as const, km: d.span },
    { i: n * 2 + 1, day: d, kind: "night" as const, km: [d.span[1], d.span[1]] as [number, number] },
  ]);
}

/** Where the dot is, a fraction `p` of the way through a step. */
function pointAt(step: Step, p: number): LngLat {
  const prof = step.day.profile;
  if (step.kind === "night" || prof.length < 2) return step.day.night.ll;
  const k = step.km[0] + (step.km[1] - step.km[0]) * p;
  let lo = 0;
  let hi = prof.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (prof[m][0] < k) lo = m;
    else hi = m;
  }
  const a = prof[lo];
  const b = prof[hi];
  const t = b[0] === a[0] ? 0 : (k - a[0]) / (b[0] - a[0]);
  return [a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
}

/** The panel scrolls on a wide screen; on a phone the page does, under the map. */
function panelScroller(panel: HTMLElement | null) {
  return panel && getComputedStyle(panel).overflowY === "auto" ? panel : null;
}

/** The reading line, in viewport px: the step crossing it is the one on the map. */
function readingLine(panel: HTMLElement | null) {
  const sc = panelScroller(panel);
  if (sc) {
    const r = sc.getBoundingClientRect();
    return r.top + sc.clientHeight * 0.42;
  }
  // Under the sticky map (45dvh) and the progress bar, a third of the way down what's left.
  return window.innerHeight * 0.45 + window.innerHeight * 0.55 * 0.35;
}

/** Put a day's top (its title) just under the sticky progress bar, so none of it is hidden. */
const wideNow = () => window.matchMedia("(min-width: 1024px)").matches;

function scrollToDay(panel: HTMLElement | null, day: number, force?: ScrollBehavior) {
  const el = document.getElementById(`day-${day}`);
  const bar = panel?.querySelector<HTMLElement>("[data-progress]");
  if (!el || !bar) return;
  const sc = panelScroller(panel);
  const base = sc ? sc.getBoundingClientRect().top : 0;
  const under = base + (parseFloat(getComputedStyle(bar).top) || 0) + bar.offsetHeight;
  const delta = el.getBoundingClientRect().top - under;
  const viewport = sc ? sc.clientHeight : window.innerHeight;
  const behavior = force ?? (Math.abs(delta) < viewport * 1.5 ? "smooth" : "instant");
  if (sc) sc.scrollBy({ top: delta, behavior });
  else window.scrollBy({ top: delta, behavior });
}

export function ScrollExplorer({ data: raw, theme = DEFAULT_THEME }: { data: ExploreData; theme?: ExploreTheme }) {
  const data = useThemedData(raw, theme);
  const steps = useMemo(() => buildSteps(data.days), [data.days]);
  const total = data.days.at(-1)!.span[1];

  const panel = useRef<HTMLElement>(null);
  const [active, setActive] = useState<number | null>(null);
  /** Where you are: the dot on the map and how far along the hike (km). */
  const [pos, setPos] = useState<{ ll: LngLat | null; km: number }>({ ll: null, km: 0 });
  const [chartHover, setChartHover] = useState<LngLat | null>(null);
  const padding = usePanelPadding();

  const step = active == null ? null : steps[active];
  const activeDay = step?.day.day ?? null;
  const selection = useMemo<Selection>(() => ({ day: activeDay }), [activeDay]);

  // ---------- scroll → the step on the reading line, and how far through it ----------
  useEffect(() => {
    const root = panel.current;
    if (!root) return;
    const els = [...root.querySelectorAll<HTMLElement>("[data-step]")];
    let raf = 0;
    let current = -2;
    let lastDay: number | null = null;

    const update = () => {
      raf = 0;
      const line = readingLine(root);
      const rects = els.map((el) => el.getBoundingClientRect());
      // A walk is sized to its content, but the dot crosses it over a steady stretch of scroll (what paces the map).
      // That stretch can run on past the walk into the night below; never into the next walk.
      const pace = window.innerHeight * (wideNow() ? 0.52 : 0.46);
      const windows: [number, number][] = [];
      let prevEnd = -Infinity;
      for (const [i, r] of rects.entries()) {
        const start = Math.max(r.top, prevEnd);
        let end = r.bottom;
        if (steps[i].kind === "walk") {
          let next = i + 1;
          while (next < els.length && steps[next].kind === "night") next++;
          const n = rects[next];
          const room = !n ? Infinity : n.top - r.top;
          end = r.top + Math.max(r.height, Math.min(pace, room));
        }
        windows.push([start, Math.max(end, start + 1)]);
        prevEnd = windows[i][1];
      }
      let idx: number | null = null;
      let p = 0;
      for (const [i, el] of els.entries()) {
        const [start, end] = windows[i];
        if (start > line) {
          // A day's header (cover, title) on the line counts as that day starting: its first step, not yet begun.
          const section = el.closest("section");
          if (section && section.firstElementChild!.getBoundingClientRect().top <= line && els[i - 1]?.closest("section") !== section) {
            idx = i;
            p = 0;
          }
          break;
        }
        if (end > line) {
          idx = i;
          p = (line - start) / (end - start);
          break;
        }
        // Between steps (a day's header), the step above stays on, finished. Past the end, it resets.
        idx = i === els.length - 1 ? null : i;
        p = 1;
      }
      const past = idx == null && els.length > 0 && windows.at(-1)![1] <= line;
      if (idx !== current) {
        // Steps before the current one are done; the ones after haven't started.
        const done = idx ?? (past ? els.length : 0);
        els.forEach((el, i) => el.style.setProperty("--p", i < done ? "1" : "0"));
        els[current]?.removeAttribute("data-current");
        if (idx != null) els[idx].setAttribute("data-current", "");
        current = idx ?? -1;
        setActive(idx);
        const day = idx == null ? null : steps[idx].day.day;
        if (day !== lastDay) {
          lastDay = day;
          const url = day == null ? window.location.pathname + window.location.search : `#day-${day}`;
          history.replaceState(history.state, "", url);
        }
      }
      if (idx != null) {
        els[idx].style.setProperty("--p", p.toFixed(4));
        const s = steps[idx];
        setPos({ ll: pointAt(s, p), km: s.km[0] + (s.km[1] - s.km[0]) * p });
      } else {
        // Before the start: nothing walked. Past the end: everything.
        setPos({ ll: null, km: past ? total : 0 });
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };

    // Arriving at #day-4: put that day's top just under the progress bar.
    const hash = /^#day-(\d+)$/.exec(window.location.hash);
    // After the browser's own jump to the anchor (which doesn't know about the sticky map), so this one wins.
    const toHash = hash ? window.setTimeout(() => scrollToDay(root, Number(hash[1]), "instant"), 120) : 0;

    update();
    root.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      root.removeEventListener("scroll", onScroll);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(raf);
      window.clearTimeout(toHash);
    };
  }, [steps, total]);

  // ---------- jumping: from the map, the progress bar and the day pager ----------
  const jumpTo = useCallback((sel: Selection) => {
    const root = panel.current;
    if (sel.day == null) {
      const sc = panelScroller(root);
      if (sc) sc.scrollTo({ top: 0, behavior: "smooth" });
      else window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    scrollToDay(root, sel.day);
  }, []);

  const onChartHover = useCallback((p: ProfilePoint | null) => setChartHover(p ? [p[2], p[3]] : null), []);

  return (
    <div
      className="relative flex flex-col bg-background text-foreground lg:block lg:h-[calc(100dvh-4rem-1px)] lg:overflow-hidden"
      style={theme.vars}
    >
      <div className="sticky top-0 z-20 h-[45dvh] shadow-md lg:absolute lg:inset-0 lg:z-auto lg:h-full lg:shadow-none">
        <ExploreMap
          data={data}
          selection={selection}
          hoverPoint={chartHover ?? pos.ll}
          onSelect={jumpTo}
          padding={padding}
          theme={theme}
        />
        {/* What's on the map right now, over its bottom edge on a wide screen. */}
        <NowCard step={step} />
      </div>

      <aside
        ref={panel}
        aria-label="The hike, day by day"
        className="relative bg-background lg:absolute lg:top-4 lg:bottom-4 lg:left-4 lg:z-10 lg:w-[440px] lg:overflow-y-auto lg:overscroll-contain lg:rounded-2xl lg:shadow-xl"
      >
        <Progress days={data.days} km={pos.km} step={step} total={total} onDay={(day) => jumpTo({ day })} />
        <Story data={data} steps={steps} theme={theme} onHover={onChartHover} onJump={jumpTo} />
      </aside>

      <p aria-live="polite" className="sr-only">
        {step ? `Map: Day ${step.day.day}, ${stepTitle(step)}` : "Map showing the whole hike"}
      </p>
    </div>
  );
}

const stepTitle = (s: Step) => (s.kind === "walk" ? `${s.day.from} → ${s.day.to}` : `Night ${s.day.day}, ${s.day.night.name}`);
const NightIcon = ({ day, className }: { day: ExploreDay; className?: string }) =>
  day.night.kind === "Hut" ? <Tent className={className} aria-hidden /> : <Hotel className={className} aria-hidden />;

// ---------- the bar across the top of the panel ----------

/**
 * Ten bars, one per day, sized by its distance, filling in as you scroll: where you are in the whole hike, and a
 * way to jump to any day. Sticks to the top of the panel (just under the map on a phone).
 */
function Progress({ days, km, step, total, onDay }: { days: ExploreDay[]; km: number; step: Step | null; total: number; onDay: (day: number) => void }) {
  const mi = km / 1.609344;
  return (
    <div data-progress className="sticky top-[45dvh] z-10 border-b bg-background/95 px-5 pt-3 pb-2.5 backdrop-blur sm:px-6 lg:top-0 lg:rounded-t-2xl">
      <div className="flex h-2.5 gap-[3px]" role="group" aria-label="Jump to a day">
        {days.map((d) => {
          const f = Math.min(1, Math.max(0, (km - d.span[0]) / (d.span[1] - d.span[0] || 1)));
          const on = step?.day.day === d.day;
          return (
            <button
              key={d.day}
              type="button"
              onClick={() => onDay(d.day)}
              aria-label={`Day ${d.day}: ${d.from} to ${d.to}`}
              aria-current={on ? "step" : undefined}
              title={`Day ${d.day} · ${d.from} → ${d.to}`}
              className="relative h-full overflow-hidden rounded-full transition-transform hover:scale-y-150"
              style={{ flexGrow: d.span[1] - d.span[0], flexBasis: 0, background: `color-mix(in oklab, ${d.color} 18%, transparent)` }}
            >
              <span className="absolute inset-y-0 left-0 w-full origin-left rounded-full" style={{ background: d.color, transform: `scaleX(${f})` }} />
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-3 text-xs tabular-nums">
        <span className="truncate font-medium">
          {step ? (
            <>
              <span className="font-black tracking-[0.08em] uppercase">Day {step.day.day}</span>
              <span className="text-muted-foreground"> of {days.length} · {step.day.from} → {step.day.to}</span>
            </>
          ) : (
            <span className="text-muted-foreground">{km >= total ? "The whole hike" : "Scroll to start walking"}</span>
          )}
        </span>
        <span className="shrink-0 text-muted-foreground">
          <span className="u-imperial">
            {Math.round(mi)} of {Math.round(total / 1.609344)} mi
          </span>
          <span className="u-metric">
            {Math.round(km)} of {Math.round(total)} km
          </span>
        </span>
      </div>
    </div>
  );
}

/** The step on the map, as a chip on the map's bottom edge (wide screens; on a phone the progress bar says it). */
function NowCard({ step }: { step: Step | null }) {
  if (!step) return null;
  const night = step.kind === "night";
  return (
    <div className="pointer-events-none absolute bottom-6 left-[calc(440px+3rem)] hidden max-w-[calc(100%-440px-12rem)] lg:block">
      <div className="flex items-center gap-2.5 rounded-full bg-background/95 py-1.5 pr-4 pl-1.5 text-sm shadow-md backdrop-blur">
        <span className="grid size-7 shrink-0 place-items-center rounded-full text-white" style={{ background: night ? "var(--foreground)" : step.day.color }}>
          {night ? <NightIcon day={step.day} className="size-3.5" /> : <span className="text-[11px] font-black">{step.day.day}</span>}
        </span>
        <span className="truncate">
          <span className="font-black tracking-[0.08em] uppercase">Day {step.day.day}</span>
          <span className="text-muted-foreground"> · {stepTitle(step)}</span>
        </span>
      </div>
    </div>
  );
}

// ---------- the story ----------

/** Everything in the panel under the progress bar. Memoised: it doesn't change as you scroll, only the map does. */
const Story = memo(function Story({
  data,
  steps,
  theme,
  onHover,
  onJump,
}: {
  data: ExploreData;
  steps: Step[];
  theme: ExploreTheme;
  onHover: (p: ProfilePoint | null) => void;
  onJump: (s: Selection) => void;
}) {
  const bands = useMemo(() => data.days.map((d) => ({ from: d.span[0], to: d.span[1], color: d.color, key: d.day })), [data.days]);
  return (
    <div className="px-5 sm:px-6">
      <Intro data={data} theme={theme} bands={bands} onHover={onHover} onStart={() => onJump({ day: 1 })} />
      {data.days.map((d) => (
        <DayChapter key={d.day} day={d} steps={steps.filter((s) => s.day.day === d.day)} title={data.title} onHover={onHover} />
      ))}
      <Outro data={data} onTop={() => onJump({ day: null })} />
    </div>
  );
});

function Intro({
  data,
  theme,
  bands,
  onHover,
  onStart,
}: {
  data: ExploreData;
  theme: ExploreTheme;
  bands: { from: number; to: number; color: string; key: number }[];
  onHover: (p: ProfilePoint | null) => void;
  onStart: () => void;
}) {
  return (
    <section aria-labelledby="scroll-title" className="space-y-5 pt-5 pb-10">
      <header className="space-y-1.5">
        <h1 id="scroll-title" className={theme.titleClass}>
          {data.title}
        </h1>
        <p className="text-sm text-muted-foreground">
          {rangeFmt(data.startDate, data.endDate)} · {data.from} → {data.to}
        </p>
        <p className="pt-1 text-sm leading-relaxed">{data.intro}</p>
      </header>

      <dl className="grid grid-cols-3 gap-2 sm:gap-3">
        <Stat label="Distance">
          <Distance {...data.totals.distance} decimals={0} />
        </Stat>
        <Stat label="Climb">
          <Elevation ft={data.totals.ascent.ft} m={data.totals.ascent.m} />
        </Stat>
        <Stat label="Days">{data.days.length}</Stat>
      </dl>

      <ElevationChart label="Elevation across the whole hike" points={data.profile} bands={bands} onHover={onHover} height={88} />

      <div className="grid grid-cols-2 gap-2">
        <Link
          href={PAGES.playback}
          className="flex items-center justify-center gap-2 rounded-full bg-foreground px-4 py-2.5 text-sm font-medium text-background hover:opacity-90"
        >
          <Play className="size-4 fill-current" aria-hidden />
          Playback
        </Link>
        <Link
          href={PAGES.explore}
          className="flex items-center justify-center gap-2 rounded-full bg-muted px-4 py-2.5 text-sm font-medium hover:bg-muted/70"
        >
          <MapIcon className="size-4" aria-hidden />
          Route explorer
        </Link>
      </div>
      <GpxMenu title={data.title} days={data.days.length} />

      <button
        type="button"
        onClick={onStart}
        className="group mx-auto flex flex-col items-center gap-1.5 pt-6 text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase hover:text-foreground"
      >
        Scroll to start
        <ArrowDown className="size-4 animate-bounce motion-reduce:animate-none" aria-hidden />
      </button>
    </section>
  );
}

function DayChapter({ day, steps, title, onHover }: { day: ExploreDay; steps: Step[]; title: string; onHover: (p: ProfilePoint | null) => void }) {
  return (
    <section id={`day-${day.day}`} aria-labelledby={`day-${day.day}-title`} className="border-t pt-6 pb-10" style={{ "--c": day.color } as CSSProperties}>
      <div className="border-l-4 pl-3" style={{ borderColor: day.color }}>
        <DayTitle day={day} />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="text-xs text-muted-foreground">{shortDay(day.date)}</span>
        <DayStatsLine {...day} />
      </div>

      <ol className="mt-6">
        {steps.map((s) => (
          <StepRow key={s.i} step={s} onHover={onHover} />
        ))}
      </ol>

      <DayLinks day={day} title={title} />
    </section>
  );
}

function DayTitle({ day, className }: { day: ExploreDay; className?: string }) {
  return (
    <span className={cn("block", className)}>
      <span className="block text-[11px] font-black tracking-[0.18em] uppercase opacity-80">Day {String(day.day).padStart(2, "0")}</span>
      <span id={`day-${day.day}-title`} className="mt-0.5 block text-xl leading-tight font-black tracking-[0.04em] text-balance uppercase">
        {day.from} → {day.to}
      </span>
    </span>
  );
}

/**
 * One step on the day's line. The rail on the left fills in the day's colour as you scroll through it (--p, set by
 * the scroll), in step with the dot on the map.
 */
function StepRow({ step, onHover }: { step: Step; onHover: (p: ProfilePoint | null) => void }) {
  const { day } = step;
  const walk = step.kind === "walk";
  return (
    <li id={walk ? `walk-${day.day}` : `night-${day.day}`} data-step={step.i} className="group relative grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3" style={{ "--p": 0 } as CSSProperties}>
      {/* rail: a grey track, filled in the day's colour up to --p */}
      <div className="relative flex justify-center">
        {walk && (
          <span aria-hidden className="absolute top-7 bottom-0 w-[3px] overflow-hidden rounded-full bg-muted">
            <span className="absolute inset-x-0 top-0 h-full origin-top" style={{ background: "var(--c)", transform: "scaleY(var(--p))" }} />
          </span>
        )}
        <span
          className={cn(
            "relative z-[1] grid size-7 place-items-center rounded-full border-2 text-[11px] font-black transition-colors",
            walk ? "border-(--c) bg-background text-(--c) group-data-[current]:bg-(--c) group-data-[current]:text-white" : "border-foreground bg-foreground text-background",
          )}
          aria-hidden
        >
          {walk ? null : <NightIcon day={day} className="size-3.5" />}
        </span>
      </div>

      <div className={cn("min-w-0", walk ? "pb-8" : "pb-6")}>
        {walk ? (
          <>
            <div className="relative">
              <ElevationChart label={`Day ${day.day} elevation`} points={day.profile} onHover={onHover} height={64} />
              {/* Where the dot is, on the profile: shaded behind, a line at the dot. */}
              <span aria-hidden className="pointer-events-none absolute top-0 left-0 h-16 w-full opacity-0 transition-opacity group-data-[current]:opacity-100">
                <span className="absolute inset-y-0 left-0 w-full origin-left bg-(--c)/10" style={{ transform: "scaleX(var(--p))" }} />
                <span className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-(--c)" style={{ left: "calc(var(--p) * 100%)" }} />
              </span>
            </div>
            <div className="mt-2">
              <HighPoint day={day} />
            </div>
          </>
        ) : (
          <div className="rounded-xl bg-muted p-1 transition-shadow group-data-[current]:shadow-[inset_0_0_0_2px_var(--foreground)]">
            <p className="px-2.5 pt-2 pb-1 text-[11px] font-black tracking-[0.12em] uppercase">Night {day.day}</p>
            <StayCard day={day} />
          </div>
        )}
      </div>
    </li>
  );
}

function Outro({ data, onTop }: { data: ExploreData; onTop: () => void }) {
  return (
    <footer className="border-t pt-8 pb-[40vh]">
      <p className="text-3xl font-black tracking-[0.06em] uppercase">{data.to}.</p>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        {data.days.length} days on foot from {data.from}: <Distance {...data.totals.distance} decimals={0} /> and{" "}
        <Elevation ft={data.totals.ascent.ft} m={data.totals.ascent.m} /> of climbing.
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" onClick={onTop} className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium hover:bg-muted">
          <ArrowUp className="size-4" aria-hidden /> Back to the start
        </button>
        <Link href={PAGES.playback} className="inline-flex items-center gap-1.5 rounded-full bg-foreground px-3.5 py-1.5 text-sm font-medium text-background hover:opacity-90">
          <Play className="size-4 fill-current" aria-hidden /> Watch the playback
        </Link>
      </div>
    </footer>
  );
}

