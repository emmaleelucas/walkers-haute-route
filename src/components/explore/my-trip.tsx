"use client";
/*
 * The route explorer, after the Lofoten site's My trip (trip-v3.tsx, Dec 16–20, 2026): the map takes the right of the
 * page; on the left the title and totals, then the ten days as cards. Pointing at a card lights its day up on the map
 * without moving it; a click opens the day in the left column (side by side, the card morphs into the day's head) and
 * the map frames it. Each day has its address (#day-3), so Back goes back to the list. The Flyover opens over the page,
 * out of the map (inline-playback.tsx).
 *
 * This is the plan, not a finished trip: no photos, notes, Strava or measured weather (the Lofoten site's have them).
 * An open day says its distance, climb and descent, its high point, where we sleep (and whether it's booked), its
 * AllTrails route and GPX.
 */
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { MountainIcon, ArrowDownRightIcon, ArrowUpRightIcon, BedDoubleIcon, DownloadIcon, ExternalLinkIcon, HouseIcon, MapPinIcon, PhoneIcon, PlayIcon, UtensilsCrossedIcon } from "lucide-react";
import { Distance, Elevation } from "@/components/units/units";
import { PAGES } from "@/lib/paths";
import { downloadGpx } from "./gpx";
import { keyboardOnly, mouseOnly } from "./hover";
import { InlinePlayback } from "./inline-playback";
import { needsBooking, type ExploreData, type ExploreDay, type LngLat } from "./model";
import { MORPH, TileArrow } from "./morph";
import { TripMap } from "./trip-map";
import type { Tour } from "@/components/tour/model";

const spring = { type: "spring", stiffness: 240, damping: 30 } as const;
const ACCENT = "var(--lab-accent)";
const GREY = "var(--lab-stone)";
/** The route's one colour, for the profile's bands too (the map draws the route in it). */
const ROUTE_COLOR = "#c8553d";

const dayFmt = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const dateLabel = (iso: string) => dayFmt.format(new Date(`${iso}T00:00:00Z`));
const rangeFmt = (a: string, b: string) => {
  const f = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return `${f.format(new Date(`${a}T00:00:00Z`))} – ${f.format(new Date(`${b}T00:00:00Z`))}, ${b.slice(0, 4)}`;
};

/** Side by side (lg): the days beside the map, where a card can morph into its day's head. */
function useWide() {
  return useSyncExternalStore(
    (on) => {
      const mq = window.matchMedia("(min-width: 1024px)");
      mq.addEventListener("change", on);
      return () => mq.removeEventListener("change", on);
    },
    () => window.matchMedia("(min-width: 1024px)").matches,
    () => true,
  );
}

const dayInHash = () => {
  const m = window.location.hash.match(/^#day-(\d+)$/);
  return m ? Number(m[1]) : null;
};

export function MyTrip({ data: raw, tour }: { data: ExploreData; tour: Tour }) {
  const data = useMemo(() => ({ ...raw, days: raw.days.map((d) => ({ ...d, color: ROUTE_COLOR })) }), [raw]);
  const all = data.days;
  const [day, setDay] = useState<number | null>(null);
  // Lines under the pointer (a day's card), lit on the map without moving it.
  const [hover, setHover] = useState<LngLat[][] | null>(null);
  // The day whose high point is marked on the map: its card or its High point row under the pointer.
  const [peak, setPeak] = useState<number | null>(null);
  const dayRef = useRef(day);
  useEffect(() => {
    dayRef.current = day;
  });
  const wide = useWide();
  // Only one card at a time is linked to the open day's head, under a name new to each opening, so no card flies in
  // from a stale place: the card pressed, or, going back, the open day's.
  const [link, setLink] = useState({ day: 0, gen: 0 });
  const [returning, setReturning] = useState(false);
  const ready = (n: number) => setLink((l) => (l.day === n ? l : { day: n, gen: l.gen + 1 }));
  const backTo = (from: number | null) => {
    if (from === null) return;
    setLink((l) => ({ day: from, gen: l.gen }));
    setReturning(true);
  };
  const morphId = (n: number) => `day-morph-${n}-${link.gen}`;
  // Where the list was scrolled when a day opened, so going back lands there.
  const listEl = useRef<HTMLDivElement | null>(null);
  const saved = useRef(0);
  const restore = (el: HTMLDivElement | null) => {
    listEl.current = el;
    if (el) el.scrollTop = saved.current;
  };

  // #day-3 opens day 3 (on load, and with Back and Forward); none is the list.
  useEffect(() => {
    const sync = () => {
      const n = dayInHash();
      const valid = n && all.some((d) => d.day === n) ? n : null;
      if (valid === dayRef.current) return;
      if (!valid) backTo(dayRef.current);
      setDay(valid);
      setHover(null);
    };
    sync();
    window.addEventListener("popstate", sync);
    window.addEventListener("hashchange", sync);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("hashchange", sync);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- set up once
  }, []);

  const open = (n: number | null) => {
    setHover(null);
    if (n === day) return;
    if (n === null) backTo(day);
    else setReturning(false);
    if (wide && day === null) saved.current = listEl.current?.scrollTop ?? 0;
    setDay(n);
    window.scrollTo({ top: 0 });
    const { pathname, search } = window.location;
    window.history.pushState(window.history.state, "", `${pathname}${search}${n ? `#day-${n}` : ""}`);
  };

  const d = all.find((x) => x.day === day);

  return (
    <div className="trip min-h-[calc(100svh-4rem-1px)] p-2 sm:p-3">
      {/* The Flyover opens here, out of the map: its buttons on this page don't leave it. */}
      <InlinePlayback tour={tour} />
      <div className="grid gap-2 sm:gap-3 lg:grid-cols-[23rem_minmax(0,1fr)] xl:grid-cols-[25rem_minmax(0,1fr)]">
        {/* The map: on a phone above the days, as a short picture that opens full screen; from lg the right of the page,
            staying put. data-map-slot: the Flyover starts from the view it shows. */}
        <div data-map-slot className="relative isolate h-[30svh] min-h-[200px] overflow-hidden rounded-[20px] bg-[var(--lab-sea)] sm:h-[40svh] lg:sticky lg:top-[calc(4rem+13px)] lg:col-start-2 lg:row-start-1 lg:h-[calc(100svh-4rem-1px-24px)]">
          <TripMap data={data} focus={day} hover={hover} peak={peak} onDay={(n) => open(n)} />
        </div>
        {/* From lg the window's height beside the map: only what's under the header scrolls. */}
        <div className="min-w-0 max-lg:contents lg:sticky lg:top-[calc(4rem+13px)] lg:col-start-1 lg:row-start-1 lg:h-[calc(100svh-4rem-1px-24px)]">
          {wide ? (
            // Side by side the list and the day swap in one go, so the card and the head can morph into each other.
            <LayoutGroup id="trip-days">
              {d ? (
                <DayView key={d.day} d={d} all={all} open={open} setPeak={setPeak} morphId={morphId(d.day)} />
              ) : (
                <div key="list" className={COLUMN}>
                  <motion.div ref={restore} layoutScroll className="space-y-2 max-lg:contents sm:space-y-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:rounded-[20px]">
                    <motion.div className={`shrink-0 ${FIRST}`} initial={returning ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={{ duration: 0.3, delay: 0.06 }}>
                      <TripHeader data={data} />
                    </motion.div>
                    <DayList days={all} open={open} setHover={setHover} setPeak={setPeak} morph={{ id: (n) => (n === link.day ? morphId(n) : undefined), ready, returning, from: link.day }} />
                  </motion.div>
                </div>
              )}
            </LayoutGroup>
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              {d ? (
                <DayView key={d.day} d={d} all={all} open={open} setPeak={setPeak} />
              ) : (
                <motion.div key="list" className={COLUMN} exit={{ opacity: 0, transition: { duration: 0.15 } }}>
                  <div className={`shrink-0 ${FIRST}`}>
                    <TripHeader data={data} />
                  </div>
                  <div className={SCROLL}>
                    <DayList days={all} open={open} setHover={setHover} setPeak={setPeak} />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          )}
        </div>
      </div>
    </div>
  );
}

// Below lg the column is no box of its own: its parts sit in the page's grid, so the title card can come before the
// map (FIRST), and the grid's gap spaces them.
const COLUMN = "max-lg:contents lg:flex lg:h-full lg:flex-col lg:gap-3";
const FIRST = "max-lg:-order-1";
/** An open day's cards: scrolling only when taller than the column, not stretched to fill it. */
const DAY_SCROLL = "space-y-2 sm:space-y-3 lg:min-h-0 lg:shrink lg:overflow-y-auto lg:overscroll-contain lg:rounded-[20px]";
const SCROLL = "space-y-2 sm:space-y-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:rounded-[20px]";

// ---------- the title and totals ----------

/** The trip's dates and name, the two totals as big tiles, then the Flyover and the whole route's GPX. */
function TripHeader({ data }: { data: ExploreData }) {
  return (
    <div className="shrink-0 space-y-2 sm:space-y-3">
      <div className="rounded-[20px] bg-[var(--lab-ink)] p-5 text-[var(--lab-on-ink)]">
        <p className="font-sans text-xs tracking-wide uppercase opacity-80">{rangeFmt(data.startDate, data.endDate)}</p>
        <h1 className="mt-1 text-[clamp(1.75rem,2.8vw,2.6rem)] leading-[0.95] font-light tracking-[-0.04em] text-balance">
          {data.days.length} days from {data.from} to {data.to}
        </h1>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:gap-3">
        <div className="rounded-[20px] p-4 text-white" style={{ background: ACCENT }}>
          <span className="font-sans text-xs uppercase">Distance</span>
          <p className="text-3xl font-light whitespace-nowrap tabular-nums">
            <Distance {...data.totals.distance} decimals={1} />
          </p>
        </div>
        <div className="rounded-[20px] bg-[var(--lab-card)] p-4">
          <span className="font-sans text-xs uppercase" style={{ color: GREY }}>
            Elevation
          </span>
          <p className="text-3xl font-light whitespace-nowrap tabular-nums">
            <Elevation {...data.totals.ascent} />
          </p>
        </div>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:gap-3">
        <Link href={PAGES.flyover} className="group flex items-center justify-center gap-2.5 rounded-[16px] bg-[var(--lab-ink)] py-1.5 font-sans text-[15px] text-[var(--lab-on-ink)] transition-colors duration-300 ease-out hover:bg-[var(--lab-accent)]">
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[var(--lab-on-ink)] text-[var(--lab-ink)] transition duration-300 ease-out group-hover:scale-110 group-hover:text-[var(--lab-accent)]">
            <PlayIcon className="ml-0.5 size-3 fill-current" aria-hidden />
          </span>
          Flyover
        </Link>
        <button
          type="button"
          onClick={() => downloadGpx({ title: data.title })}
          title={`The whole route: all ${data.days.length} days, one track per day`}
          className="flex w-[92px] items-center justify-center gap-1.5 rounded-[16px] bg-[var(--lab-card)] py-1.5 font-sans text-sm transition-shadow hover:shadow-sm"
        >
          <DownloadIcon className="size-4" aria-hidden />
          GPX
        </button>
      </div>
    </div>
  );
}

// ---------- the days ----------

/** Distance, ascent and descent on one line. */
function Stats({ d, className = "" }: { d: ExploreDay; className?: string }) {
  return (
    <span className={`flex flex-wrap items-center gap-x-2.5 text-xs tabular-nums ${className}`} style={{ color: GREY }}>
      <Distance {...d.distance} decimals={1} />
      <span className="inline-flex items-center gap-0.5">
        <ArrowUpRightIcon className="size-3.5" aria-label="Ascent" />
        <Elevation {...d.ascent} />
      </span>
      <span className="inline-flex items-center gap-0.5">
        <ArrowDownRightIcon className="size-3.5" aria-label="Descent" />
        <Elevation {...d.descent} />
      </span>
    </span>
  );
}

/** Side by side, the morph's part in the list: which card is linked to the open day's head, and whether the list is coming back. */
type ListMorph = { id: (n: number) => string | undefined; ready: (n: number) => void; returning: boolean; from: number };

/** The ten days as cards: the day and date, where it goes from and to, the distance, ascent and descent, and a mark
 *  on a night still to book. Pointing at a card lights its day up on the map. */
function DayList({ days, open, setHover, setPeak, morph }: { days: ExploreDay[]; open: (n: number) => void; setHover: (l: LngLat[][] | null) => void; setPeak: (n: number | null) => void; morph?: ListMorph }) {
  return (
    <motion.ul
      initial={morph ? false : { opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.15 } }}
      transition={spring}
      // One column beside the map; on a phone or tablet, under the map, two fit.
      className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1"
      onMouseLeave={() => {
        setHover(null);
        setPeak(null);
      }}
    >
      {days.map((d) => (
        <li key={d.day}>
          <DayCardLink
            morph={morph}
            n={d.day}
            href={`#day-${d.day}`}
            onClick={(e) => {
              if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                e.preventDefault();
                open(d.day);
              }
            }}
            onPointerEnter={mouseOnly(() => {
              setHover([d.line]);
              setPeak(d.day);
            })}
            onFocus={keyboardOnly(() => {
              setHover([d.line]);
              setPeak(d.day);
            })}
            onBlur={() => {
              setHover(null);
              setPeak(null);
            }}
          >
            <span className="min-w-0 flex-1 font-sans">
              <span className="flex items-center gap-1.5 text-xs" style={{ color: GREY }}>
                Day {d.day} – {dateLabel(d.date)}
                {needsBooking(d.night.status) && <span className="size-1.5 rounded-full bg-[var(--lab-accent)]" title="Stay not booked yet" aria-label="Stay not booked yet" />}
              </span>
              <span className="mt-0.5 block text-[15px] leading-snug font-medium text-balance">
                {d.from} → {d.to}
              </span>
              <Stats d={d} className="mt-1" />
            </span>
            <TileArrow />
          </DayCardLink>
        </li>
      ))}
    </motion.ul>
  );
}

// On hover a card takes the palette's sea, a glacier grey. Only colour and shadow ease by CSS: a CSS transition on
// transform would trail motion's morph.
const DAY_CARD =
  "group flex h-full items-center gap-3 rounded-[20px] bg-[var(--lab-card)] py-3 pr-3 pl-4 transition-[background-color,box-shadow] duration-300 ease-out hover:bg-[var(--lab-sea)] hover:shadow-sm focus-visible:bg-[var(--lab-sea)]";

/** A day's card. Side by side it's one shape with the open day's head: pressed, it's linked, and opening the day
 *  morphs it into the head; going back, the head morphs back into it and the other cards fade in round it. */
function DayCardLink({ morph, n, children, ...rest }: { morph?: ListMorph; n: number; children: ReactNode } & Omit<React.ComponentProps<"a">, "className" | "children">) {
  if (!morph)
    return (
      <a {...rest} className={DAY_CARD}>
        {children}
      </a>
    );
  const id = morph.id(n);
  const back = morph.returning;
  const self = back && n === morph.from;
  return (
    <motion.a
      {...(rest as object)}
      layoutId={id}
      onPointerDown={() => morph.ready(n)}
      onFocus={(e: React.FocusEvent<HTMLAnchorElement>) => {
        morph.ready(n);
        rest.onFocus?.(e);
      }}
      initial={back && !self ? { opacity: 0 } : false}
      animate={{ opacity: 1 }}
      transition={{ ...MORPH, opacity: { duration: 0.3, delay: 0.06 } }}
      style={{ borderRadius: 20, position: "relative", zIndex: id ? 1 : 0 }}
      className={DAY_CARD}
    >
      <motion.span layout="position" transition={MORPH} initial={self ? { opacity: 0 } : false} animate={{ opacity: 1, transition: { duration: 0.25, delay: 0.08 } }} className="flex min-w-0 flex-1 items-center gap-3">
        {children}
      </motion.span>
    </motion.a>
  );
}

// ---------- an open day ----------

/** A white card with a heading in the page's light display type. */
function Card({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="rounded-[20px] bg-[var(--lab-card)] p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xl leading-tight font-light tracking-[-0.02em]">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** The head of an open day: the way back, the date, "Day 5" and where it goes; across from them, its Flyover. */
function DayHead({ d, onBack }: { d: ExploreDay; onBack: () => void }) {
  return (
    <div className="shrink-0 rounded-[20px] bg-[var(--lab-card)] p-5">
      {/* The way back, and across from it the day's Flyover. */}
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={onBack} className="rounded-full bg-[var(--lab-chip)] px-3 py-1.5 font-sans text-xs text-[var(--lab-ink)] transition hover:bg-[var(--lab-chip-2)]">
          ← All ten days
        </button>
        <Link
          href={`${PAGES.flyover}?day=${d.day}`}
          aria-label={`Fly over Day ${d.day}`}
          className="group inline-flex w-[6.5rem] shrink-0 items-center justify-center gap-1.5 rounded-full bg-[var(--lab-ink)] py-1.5 pr-3 pl-2.5 font-sans text-xs text-[var(--lab-on-ink)] transition-colors duration-300 ease-out hover:bg-[var(--lab-accent)]"
        >
          <PlayIcon className="size-3 fill-current transition-transform duration-300 ease-out group-hover:translate-x-0.5" aria-hidden />
          Flyover
        </Link>
      </div>
      {/* One title: the day, a thin line, then its date in grey. */}
      <h1 className="mt-4 text-[clamp(1.6rem,2.3vw,2.1rem)] leading-[1.05] font-light tracking-[-0.03em] text-balance">
        Day {d.day}
        {/* A thin upright line between the day and its date, in place of a dot. */}
        <span aria-hidden className="mx-3 inline-block h-[0.75em] w-px translate-y-[0.05em] bg-[var(--lab-stone)] opacity-40" />
        <span style={{ color: GREY }}>{dateLabel(d.date)}</span>
      </h1>
      <p className="mt-2 font-sans text-[15px] font-medium text-balance">
        {d.from} → {d.to}
      </p>
    </div>
  );
}

function DayView({ d, all, open, setPeak, morphId }: { d: ExploreDay; all: ExploreDay[]; open: (n: number | null) => void; setPeak: (n: number | null) => void; morphId?: string }) {
  const i = all.findIndex((x) => x.day === d.day);
  // Side by side the head morphs out of the card; the rest rises in under it once it's on its way.
  const rise = morphId ? { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { ...MORPH, delay: 0.04 } } : {};
  const prev = all[i - 1];
  const next = all[i + 1];
  const n = all.length;
  return (
    <motion.div
      initial={morphId ? false : { opacity: 0, scale: 0.95, y: 14 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.15 } }}
      transition={spring}
      className={`${COLUMN} pb-10 lg:pb-0`}
    >
      <div className={`shrink-0 ${FIRST}`}>
        {morphId ? (
          // One white shape with the day's card, which it grows out of; its words fade in as it grows.
          <motion.div layoutId={morphId} transition={MORPH} style={{ borderRadius: 20, position: "relative", zIndex: 1 }} className="overflow-hidden bg-[var(--lab-card)]">
            {/* The card was tinted under the pointer as it was pressed: the tint fades off to the head's white. */}
            <motion.span aria-hidden initial={{ opacity: 1 }} animate={{ opacity: 0, transition: { duration: 0.3 } }} className="pointer-events-none absolute inset-0 block bg-[var(--lab-sea)]" />
            <motion.div layout="position" transition={MORPH} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: 0.25, delay: 0.06 } }} className="relative">
              <DayHead d={d} onBack={() => open(null)} />
            </motion.div>
          </motion.div>
        ) : (
          <DayHead d={d} onBack={() => open(null)} />
        )}
      </div>
      {/* Only as tall as what's in it, so the days either side follow straight on (no gap above them). */}
      <motion.div layoutScroll {...rise} className={DAY_SCROLL}>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <Tile label="Distance" accent>
            <Distance {...d.distance} decimals={1} />
          </Tile>
          <Tile label="Ascent">
            <Elevation {...d.ascent} />
          </Tile>
          <Tile label="Descent">
            <Elevation {...d.descent} />
          </Tile>
        </div>
        <HighPoint d={d} setPeak={setPeak} />
        <StayCard d={d} />
      </motion.div>
      {/* The days either side stay in view: wide, under the day's column; on a phone, pinned to the window's foot
          on a bar of the page's colour, edge to edge, so the cards don't show behind them. */}
      <motion.nav {...rise} aria-label="Other days" className="sticky bottom-0 z-10 -mx-2 -mb-2 grid shrink-0 grid-cols-2 gap-2 bg-[var(--lab-paper)] p-2 font-sans text-sm sm:-mx-3 sm:-mb-3 sm:gap-3 sm:p-3 lg:static lg:m-0 lg:bg-transparent lg:p-0">
        {prev ? <PageCard dir="prev" label={`← Day ${prev.day}`} onClick={() => open(prev.day)} /> : <PageCard dir="prev" label={`← All ${n} days`} onClick={() => open(null)} />}
        {next ? <PageCard dir="next" label={`Day ${next.day} →`} onClick={() => open(next.day)} /> : <PageCard dir="next" label={`All ${n} days →`} onClick={() => open(null)} />}
      </motion.nav>
    </motion.div>
  );
}

function Tile({ label, accent, children }: { label: string; accent?: boolean; children: ReactNode }) {
  return (
    <div className={`min-w-0 rounded-[20px] p-3 sm:p-4 ${accent ? "text-white" : "bg-[var(--lab-card)]"}`} style={accent ? { background: ACCENT } : undefined}>
      <span className="font-sans text-xs uppercase" style={accent ? undefined : { color: GREY }}>
        {label}
      </span>
      {/* A size smaller in the narrow column beside the map (lg), so "7,146 ft" fits a third of it. */}
      <p className="text-lg font-light whitespace-nowrap tabular-nums sm:text-2xl lg:text-xl xl:text-2xl">{children}</p>
    </div>
  );
}

/** The day's highest point, as a slim card. */
function HighPoint({ d, setPeak }: { d: ExploreDay; setPeak: (n: number | null) => void }) {
  // Under the pointer (or focused from the keyboard), it's marked on the map.
  return (
    <section
      aria-label="High point"
      tabIndex={0}
      onPointerEnter={mouseOnly(() => setPeak(d.day))}
      onPointerLeave={() => setPeak(null)}
      onFocus={keyboardOnly(() => setPeak(d.day))}
      onBlur={() => setPeak(null)}
      className="flex cursor-pointer items-center gap-2.5 rounded-[20px] bg-[var(--lab-card)] px-3 py-2.5 transition-colors outline-none hover:bg-[var(--lab-sea)] focus-visible:bg-[var(--lab-sea)]"
    >
      <span className="grid size-7 shrink-0 place-items-center rounded-full text-white" style={{ background: "var(--lab-ink)" }}>
        <MountainIcon className="size-3.5" aria-hidden />
      </span>
      <p className="min-w-0 truncate font-sans text-[15px] font-medium">{d.high.name ?? "High point"}</p>
      <span className="ml-auto shrink-0 rounded-full bg-[var(--lab-chip)] px-2.5 py-0.5 font-sans text-xs tabular-nums">
        <Elevation ft={d.high.ft} m={d.high.m} />
      </span>
    </section>
  );
}

/** Where we sleep: the stay, its room and meals, how to reach it, and whether it's booked yet. */
function StayCard({ d }: { d: ExploreDay }) {
  const s = d.night;
  const Icon = s.kind === "Hut" ? HouseIcon : BedDoubleIcon;
  return (
    <Card title="Where we sleep" aside={needsBooking(s.status) ? <span className="rounded-full bg-[var(--lab-accent)]/12 px-2.5 py-0.5 font-sans text-xs font-medium text-[#9c3a26]">{s.status}</span> : null}>
      <div className="space-y-3 font-sans text-sm">
        <div className="flex items-center gap-2.5">
          <span className="grid size-7 shrink-0 place-items-center rounded-full text-white" style={{ background: "var(--lab-night)" }}>
            <Icon className="size-3.5" aria-hidden />
          </span>
          <p className="min-w-0 text-[15px] font-medium">{s.name}</p>
          {s.kind && <span className="ml-auto shrink-0 rounded-full bg-[var(--lab-chip)] px-2.5 py-0.5 text-xs">{s.kind}</span>}
        </div>
        {(s.room || s.meals) && (
          <p className="flex flex-wrap gap-x-4 gap-y-1" style={{ color: GREY }}>
            {s.room && (
              <span className="inline-flex items-center gap-1.5">
                <BedDoubleIcon className="size-3.5" aria-hidden />
                {s.room}
              </span>
            )}
            {s.meals && (
              <span className="inline-flex items-center gap-1.5">
                <UtensilsCrossedIcon className="size-3.5" aria-hidden />
                {s.meals}
              </span>
            )}
          </p>
        )}
        {(s.address || s.phone || s.url) && (
          <div className="space-y-1.5 border-t border-[var(--lab-chip)] pt-3">
            {s.address && (
              <p className="flex items-start gap-1.5" style={{ color: GREY }}>
                <MapPinIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                {s.address}
              </p>
            )}
            {s.phone && (
              <a href={`tel:${s.phone.replace(/\s/g, "")}`} className="flex items-center gap-1.5 hover:text-[var(--lab-link)]" style={{ color: GREY }}>
                <PhoneIcon className="size-3.5 shrink-0" aria-hidden />
                <span className="tabular-nums">{s.phone}</span>
              </a>
            )}
            {s.url && (
              <a className="inline-flex items-center gap-1 font-medium text-[var(--lab-link)] underline underline-offset-2" href={s.url} target="_blank" rel="noopener noreferrer">
                Website
                <ExternalLinkIcon className="size-3" aria-hidden />
              </a>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}

/** The day before or after, by its number; "All ten days" where there's none. */
function PageCard({ dir, label, onClick }: { dir: "prev" | "next"; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`min-w-0 rounded-[20px] bg-[var(--lab-card)] px-4 py-3 font-medium shadow-sm transition hover:shadow-md lg:shadow-none lg:hover:shadow-sm ${dir === "next" ? "text-right" : "text-left"}`}>
      {label}
    </button>
  );
}
