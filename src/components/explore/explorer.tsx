"use client";

import { ArrowDownRight, ArrowUpRight, BedDouble, ChevronDown, Download, ExternalLink, Hotel, Map as MapIcon, MapPin, Mountain, Phone, Play, Route, ScrollText, Tent, UtensilsCrossed } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Distance, Elevation } from "@/components/units/units";
import { PAGES } from "@/lib/paths";
import { cn } from "@/lib/utils";
import { ElevationChart } from "./elevation-chart";
import { ExploreMap, type Selection } from "./explore-map";
import { downloadGpx } from "./gpx";
import { needsBooking, type ExploreData, type ExploreDay, type LngLat, type ProfilePoint } from "./model";
import { DEFAULT_THEME, type ExploreTheme } from "./themes";

// The route explorer (the home page): the whole hike on one map, with a floating panel of the ten days.
// Opening a day fits the map to it and shows its elevation, where you sleep, and its links.
// Ported from the Lofoten Long Crossing site's /explore.

const dayFmt = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
export const shortDay = (iso: string) => dayFmt.format(new Date(`${iso}T00:00:00Z`));
export const rangeFmt = (a: string, b: string) => {
  const f = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return `${f.format(new Date(`${a}T00:00:00Z`))} – ${f.format(new Date(`${b}T00:00:00Z`))}, ${b.slice(0, 4)}`;
};

/** The theme picks each day's colour; everything downstream (map, list, charts) reads it from the day. */
export function useThemedData(raw: ExploreData, theme: ExploreTheme) {
  return useMemo(() => ({ ...raw, days: raw.days.map((d, i) => ({ ...d, color: theme.dayColors[i % theme.dayColors.length] })) }), [raw, theme]);
}

/** Room taken by the floating panel, so fitted map views land beside it. */
export function usePanelPadding() {
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return wide ? { top: 60, right: 80, bottom: 60, left: 480 } : { top: 30, right: 60, bottom: 30, left: 30 };
}

export function Explorer({ data: raw, theme = DEFAULT_THEME }: { data: ExploreData; theme?: ExploreTheme }) {
  const data = useThemedData(raw, theme);
  const [selection, setSelection] = useState<Selection>({ day: null });
  const [hover, setHover] = useState<LngLat | null>(null);
  const padding = usePanelPadding();

  const select = useCallback((s: Selection) => {
    setSelection(s);
    if (s.day != null) requestAnimationFrame(() => reveal(document.getElementById(`row-day-${s.day}`)));
  }, []);

  const onChartHover = useCallback((p: ProfilePoint | null) => setHover(p ? [p[2], p[3]] : null), []);

  const selectedDay = data.days.find((d) => d.day === selection.day);
  const bands = useMemo(() => data.days.map((d) => ({ from: d.span[0], to: d.span[1], color: d.color, key: d.day })), [data.days]);

  return (
    <div className="relative flex flex-col bg-background text-foreground lg:block lg:h-[calc(100dvh-4rem-1px)] lg:overflow-hidden" style={theme.vars}>
      <div className="sticky top-0 z-20 h-[45dvh] shadow-md lg:absolute lg:inset-0 lg:z-auto lg:h-full lg:shadow-none">
        <ExploreMap data={data} selection={selection} hoverPoint={hover} onSelect={select} padding={padding} theme={theme} />
      </div>

      <aside
        aria-label="Route details"
        className="relative bg-background lg:absolute lg:top-4 lg:bottom-4 lg:left-4 lg:z-10 lg:w-[440px] lg:overflow-y-auto lg:overscroll-contain lg:rounded-2xl lg:shadow-xl"
      >
        <div className="space-y-5 p-5 sm:p-6">
          <header className="space-y-1.5">
            <h1 className={theme.titleClass}>{data.title}</h1>
            <p className="text-sm text-muted-foreground">
              {rangeFmt(data.startDate, data.endDate)} · {data.from} → {data.to}
            </p>
            <p className="pt-1 text-sm leading-relaxed">{data.intro}</p>
          </header>

          <dl className="grid grid-cols-3 gap-2 sm:gap-3">
            <Stat label="Distance">
              <Distance {...data.totals.distance} decimals={1} />
            </Stat>
            <Stat label="Elevation gain">
              <Elevation ft={data.totals.ascent.ft} m={data.totals.ascent.m} />
            </Stat>
            <Stat label="Days">{data.days.length}</Stat>
          </dl>

          <ElevationChart
            label="Elevation across the whole hike"
            points={data.profile}
            bands={bands}
            highlight={selectedDay ? selectedDay.span : null}
            onHover={onChartHover}
            height={88}
          />

          <GpxMenu title={data.title} days={data.days.length} />

          <div className="-mt-3 grid grid-cols-2 gap-2">
            <Link
              href={PAGES.playback}
              className="flex items-center justify-center gap-2 rounded-full bg-foreground px-4 py-2.5 text-sm font-medium text-background hover:opacity-90"
            >
              <Play className="size-4 fill-current" aria-hidden />
              Playback
            </Link>
            {/* The same hike told as a story: scroll down the days and the map follows. */}
            <Link
              href={PAGES.scroll}
              className="flex items-center justify-center gap-2 rounded-full border border-foreground px-4 py-2.5 text-sm font-medium hover:bg-muted"
            >
              <ScrollText className="size-4" aria-hidden />
              Scroll the story
            </Link>
          </div>

          <section aria-labelledby="list-heading" className="space-y-2">
            <h2 id="list-heading" className="text-lg font-semibold">
              Days
            </h2>
            <ul className="-mx-2 space-y-1">
              {data.days.map((d) => (
                <DayRow key={d.day} day={d} open={selection.day === d.day} onToggle={() => select({ day: selection.day === d.day ? null : d.day })}>
                  <DayDetail day={d} onHover={onChartHover} title={data.title} />
                </DayRow>
              ))}
            </ul>
          </section>
        </div>
      </aside>
    </div>
  );
}

/**
 * Bring a row into view without moving anything else: on a wide screen the panel scrolls (the page stays put);
 * on a phone the page scrolls so the row sits just under the map.
 */
function reveal(el: HTMLElement | null) {
  if (!el) return;
  const panel = el.closest("aside");
  const r = el.getBoundingClientRect();
  if (panel && getComputedStyle(panel).overflowY === "auto") {
    const p = panel.getBoundingClientRect();
    panel.scrollTo({ top: panel.scrollTop + r.top - p.top - 16, behavior: "smooth" });
    return;
  }
  window.scrollTo({ top: window.scrollY + r.top - window.innerHeight * 0.45 - 8, behavior: "smooth" });
}

// ---------- header pieces ----------

export function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dd className="text-[15px] leading-tight font-semibold whitespace-nowrap tabular-nums sm:text-[17px]">{children}</dd>
      <dt className="text-xs text-muted-foreground">{label}</dt>
    </div>
  );
}

export function GpxMenu({ title, days }: { title: string; days: number }) {
  return (
    <details className="group relative">
      <summary className="flex w-full cursor-pointer list-none items-center justify-center gap-2 rounded-full bg-muted px-4 py-2.5 text-sm font-medium hover:bg-muted/70 [&::-webkit-details-marker]:hidden">
        <Download className="size-4" aria-hidden />
        Download GPX
        <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="mt-2 grid gap-1 rounded-xl border p-1.5 text-sm">
        <button type="button" className="rounded-lg px-3 py-2 text-left hover:bg-muted" onClick={() => downloadGpx({ title })}>
          <span className="font-medium">Full route</span>
          <span className="block text-xs text-muted-foreground">All {days} days, one track per day, for a watch or phone app</span>
        </button>
        <p className="px-3 pt-1 pb-1.5 text-xs text-muted-foreground">Each day has its own download when you open it.</p>
      </div>
    </details>
  );
}

// ---------- by day ----------

export function DayStatsLine({ distance, ascent, descent }: Pick<ExploreDay, "distance" | "ascent" | "descent">) {
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-muted-foreground tabular-nums">
      <span className="inline-flex items-center gap-1">
        <Route className="size-3.5" aria-label="Distance" />
        <Distance {...distance} decimals={1} />
      </span>
      <span className="inline-flex items-center gap-1">
        <ArrowUpRight className="size-3.5" aria-label="Ascent" />
        <Elevation ft={ascent.ft} m={ascent.m} />
      </span>
      <span className="inline-flex items-center gap-1">
        <ArrowDownRight className="size-3.5" aria-label="Descent" />
        <Elevation ft={descent.ft} m={descent.m} />
      </span>
    </span>
  );
}

function DayRow({ day, open, onToggle, children }: { day: ExploreDay; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <li id={`row-day-${day.day}`} className={cn("scroll-mt-[46dvh] rounded-xl lg:scroll-mt-4", open && "bg-muted/60")}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-stretch gap-3 rounded-xl px-2 py-2.5 text-left hover:bg-muted/60">
        <span className="w-1.5 shrink-0 rounded-full" style={{ background: day.color }} aria-hidden />
        <span className="min-w-0 flex-1 space-y-0.5">
          <span className="block leading-snug font-semibold text-balance">
            Day {day.day} - {day.from} &gt; {day.to}
          </span>
          <span className="flex items-center gap-2 text-xs text-muted-foreground">
            {shortDay(day.date)}
            {needsBooking(day.night.status) && <span className="size-1.5 rounded-full bg-[#c8553d]" title="Stay not booked yet" aria-label="Stay not booked yet" />}
          </span>
          <DayStatsLine {...day} />
        </span>
        <ChevronDown className={cn("mt-1 size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open && <div className="px-2 pb-4 pl-[22px]">{children}</div>}
    </li>
  );
}

function DayDetail({ day, onHover, title }: { day: ExploreDay; onHover: (p: ProfilePoint | null) => void; title: string }) {
  return (
    <div className="space-y-5 pt-1">
      <Block title="Elevation">
        <ElevationChart label={`Day ${day.day} elevation`} points={day.profile} onHover={onHover} height={80} />
        <HighPoint day={day} />
      </Block>
      <Block title={`Night ${day.day}`}>
        <StayCard day={day} />
      </Block>
      <DayLinks day={day} title={title} />
    </div>
  );
}

export function HighPoint({ day }: { day: ExploreDay }) {
  return (
    <p className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
      <Mountain className="size-3.5" aria-hidden />
      High point{day.high.name ? `: ${day.high.name}` : ""},{" "}
      <span className="font-medium text-foreground tabular-nums">
        <Elevation ft={day.high.ft} m={day.high.m} />
      </span>
    </p>
  );
}

export function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</h3>
      {children}
    </div>
  );
}

/** Where we sleep: the stay, room and meals, how to reach it, and whether it's booked yet. */
export function StayCard({ day, className }: { day: ExploreDay; className?: string }) {
  const s = day.night;
  const Icon = s.kind === "Hut" ? Tent : Hotel;
  const facts = [s.kind, s.room, s.meals].filter(Boolean);
  return (
    <div className={cn("space-y-2.5 rounded-xl bg-background p-3.5 text-sm", className)}>
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-foreground text-background" aria-hidden>
          <Icon className="size-3.5" />
        </span>
        <div className="min-w-0">
          <p className="leading-snug font-semibold">{s.name}</p>
          {facts.length > 0 && (
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[13px] text-muted-foreground">
              {s.room && (
                <span className="inline-flex items-center gap-1">
                  <BedDouble className="size-3.5" aria-hidden />
                  {[s.kind, s.room].filter(Boolean).join(", ")}
                </span>
              )}
              {s.meals && (
                <span className="inline-flex items-center gap-1">
                  <UtensilsCrossed className="size-3.5" aria-hidden />
                  {s.meals}
                </span>
              )}
            </p>
          )}
        </div>
      </div>
      {(s.address || s.phone) && (
        <div className="space-y-1 text-[13px]">
          {s.address && (
            <p className="flex items-start gap-1.5 text-muted-foreground">
              <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {s.address}
            </p>
          )}
          {s.phone && (
            <a href={`tel:${s.phone.replace(/\s/g, "")}`} className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground">
              <Phone className="size-3.5 shrink-0" aria-hidden />
              <span className="tabular-nums">{s.phone}</span>
            </a>
          )}
        </div>
      )}
      {(needsBooking(s.status) || s.url) && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {needsBooking(s.status) && <BookingPill status={s.status!} />}
          {s.url && (
            <a className="inline-flex items-center gap-1 text-[13px] font-medium underline underline-offset-2" href={s.url} target="_blank" rel="noopener noreferrer">
              Website
              <ExternalLink className="size-3" aria-hidden />
            </a>
          )}
        </p>
      )}
    </div>
  );
}

export function BookingPill({ status }: { status: string }) {
  return <span className="rounded-full bg-[#c8553d]/12 px-2.5 py-0.5 text-xs font-medium text-[#9c3a26]">{status}</span>;
}

/** The day's AllTrails route (or a placeholder until it's added in src/data/trip.ts) and its GPX. */
export function DayLinks({ day, title }: { day: ExploreDay; title: string }) {
  const pill = "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium";
  return (
    <div className="flex flex-wrap gap-2">
      {day.alltrails ? (
        <a className={cn(pill, "bg-foreground text-background hover:opacity-90")} href={day.alltrails} target="_blank" rel="noopener noreferrer">
          <MapIcon className="size-4" aria-hidden />
          AllTrails
          <ExternalLink className="size-3" aria-hidden />
        </a>
      ) : (
        <span className={cn(pill, "border border-dashed text-muted-foreground")} title="Add this day's alltrails link in src/data/trip.ts">
          <MapIcon className="size-4" aria-hidden />
          AllTrails · not linked yet
        </span>
      )}
      <button type="button" onClick={() => downloadGpx({ title: `${title}, Day ${day.day}`, day: day.day })} className={cn(pill, "border hover:bg-muted")}>
        <Download className="size-4" aria-hidden /> Day {day.day} GPX
      </button>
    </div>
  );
}
