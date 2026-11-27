import type { Metadata } from "next";
import { ArrowUp, ExternalLink, Map as MapIcon } from "lucide-react";
import { MODE_COLORS } from "@/components/journey/colors";
import { JourneyScroll } from "@/components/journey/JourneyScroll";
import { DayStats } from "@/components/journey/DayStats";
import { StayInfo } from "@/components/journey/StayInfo";
import { StepIcon } from "@/components/journey/StepIcon";
import type { ClientStep } from "@/components/journey/store";
import { HIKE_DAYS } from "@/data/trip";
import { places, steps, type Chapter, type Step } from "@/lib/journey";
import { formatDate } from "@/lib/units";

export const metadata: Metadata = {
  title: "Walker's Haute Route 2027",
  description: "Kansas City to the Alps and back, step by step. Scroll, and the map follows.",
};

const CHAPTERS: { id: Chapter; title: string; blurb: string }[] = [
  { id: "there", title: "Getting there", blurb: "Kansas City to Chamonix" },
  { id: "crossing", title: "Walker's Haute Route", blurb: `${HIKE_DAYS.length} days on foot, Chamonix to Zermatt` },
  { id: "home", title: "Getting home", blurb: "Zermatt back to Kansas City" },
];

const clientSteps: ClientStep[] = steps.map(({ id, kind, title, meta, line, point, pins, day }) => ({ id, kind, title, meta, line, point, pins, day }));

export default function Home() {
  const indexed = steps.map((s, i) => ({ s, i }));
  return (
    <div className="mx-auto max-w-[92rem] px-4 pb-24 sm:px-6">
      <JourneyScroll steps={clientSteps} places={places}>
        <Intro />
        {CHAPTERS.map((c) => {
          const inChapter = indexed.filter(({ s }) => s.chapter === c.id);
          const dates = [...new Set(inChapter.map(({ s }) => s.date))];
          return (
            <section key={c.id} aria-labelledby={`ch-${c.id}`} className="mt-16 first-of-type:mt-10">
              <p className="text-xs font-medium tracking-widest text-[#3f7a4f] uppercase">{c.blurb}</p>
              <h2 id={`ch-${c.id}`} className="mt-1 text-3xl font-semibold tracking-tight">
                {c.title}
              </h2>
              {dates.map((date) => {
                const onDate = inChapter.filter(({ s }) => s.date === date);
                const day = onDate.find(({ s }) => s.day)?.s.day;
                return (
                  <div key={date} className="mt-8">
                    <h3 className="sticky top-[44vh] z-10 -mx-1 bg-[#f6f3ec]/90 px-1 py-2 text-sm font-medium text-stone-500 backdrop-blur lg:top-0">
                      {formatDate(date)}
                      {day && <span className="ml-2 rounded-full px-2 py-0.5 text-xs text-white" style={{ background: MODE_COLORS.walk }}>
                          Day {day}
                        </span>}
                    </h3>
                    <ol>
                      {onDate.map(({ s, i }) => (
                        <StepRow key={s.id} step={s} index={i} />
                      ))}
                    </ol>
                  </div>
                );
              })}
            </section>
          );
        })}
        <Outro />
      </JourneyScroll>
    </div>
  );
}

function Intro() {
  return (
    <header id="top" className="pt-10 pb-[20vh] lg:pt-16 lg:pb-[35vh]">
      <p className="text-xs font-medium tracking-widest text-[#3f7a4f] uppercase">Aug 24 – Sep 8, 2027</p>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight sm:text-5xl">Walker&apos;s Haute Route</h1>
      <p className="mt-4 max-w-md text-base leading-relaxed text-stone-600">
        Walker&apos;s Haute Route is a 100–120 mile (with 40,000+ feet of elevation) thru-hike beginning in Chamonix, France, and ending in
        Zermatt, Switzerland. Kevin and Emma plan to tackle the hike in 10 days, staying in mountain huts and hotels each night. Their full
        itinerary is shown below.
      </p>
    </header>
  );
}

function StepRow({ step, index }: { step: Step; index: number }) {
  const moving = !!step.line;
  // Buses, trains and flights have little to read, so they get scroll room for the map, with their text pinned in view.
  const travel = moving && step.kind !== "walk";
  return (
    <li
      data-step={index}
      className={`group relative grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-4 ${travel ? "min-h-[34vh] lg:min-h-[45vh]" : ""}`}
    >
      {/* rail */}
      <div className="relative flex items-start justify-center">
        <span aria-hidden className={`absolute inset-y-0 w-px ${moving ? "bg-stone-300" : "bg-stone-200"}`} />
        <StepIcon
          kind={step.kind}
          className={`relative mt-0.5 size-9 self-start ${travel ? "sticky top-[calc(44vh+3rem)] lg:top-[40vh]" : ""} group-data-[current]:border-(--mode) group-data-[current]:bg-(--mode) group-data-[current]:text-white`}
        />
      </div>

      {/* content */}
      <div className={`pt-1.5 pb-10 ${travel ? "sticky top-[calc(44vh+3rem)] self-start lg:top-[40vh]" : ""}`}>
        <h4
          className="font-medium text-stone-500 transition-colors group-data-[current]:text-stone-900"
          style={step.kind === "night" ? { color: MODE_COLORS.stay } : undefined}
        >
          {step.title}
        </h4>
        {step.stats ? (
          <>
            <AllTrailsLink url={step.alltrails} />
            <DayStats stats={step.stats} />
          </>
        ) : step.kind === "night" ? (
          <>
            {step.nights && <p className="mt-1 text-sm text-stone-500">{step.meta[0]}</p>}
            {step.stay && <StayInfo stay={step.stay} />}
            {(needsBooking(step.stay?.status) || step.stay?.url) && (
              <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                {needsBooking(step.stay?.status) && <BookingPill status={step.stay!.status!} />}
                {step.stay?.url && (
                  <a className="text-emerald-800 underline underline-offset-2" href={step.stay.url} target="_blank" rel="noopener noreferrer">
                    Website
                  </a>
                )}
              </p>
            )}
          </>
        ) : (
          step.meta.length > 0 && <p className="mt-1 text-sm text-stone-500 tabular-nums">{step.meta.join(" · ")}</p>
        )}
      </div>
    </li>
  );
}

/** Booked stays need no chip; anything else still needs booking. */
const needsBooking = (status?: string) => !!status && status !== "Booked";

function BookingPill({ status }: { status: string }) {
  return <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs text-orange-900">{status}</span>;
}

/** The day's AllTrails route, or a placeholder until one is added in src/data/trip.ts. */
function AllTrailsLink({ url }: { url?: string }) {
  const cls = "mt-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium";
  if (!url)
    return (
      <span className={`${cls} border border-dashed border-stone-300 text-stone-400`} title="Add this day's alltrails link in src/data/trip.ts">
        <MapIcon className="size-3.5" aria-hidden />
        AllTrails route · not linked yet
      </span>
    );
  return (
    <a className={`${cls} bg-emerald-800 text-white hover:bg-emerald-900`} href={url} target="_blank" rel="noopener noreferrer">
      <MapIcon className="size-3.5" aria-hidden />
      AllTrails route &amp; GPX
      <ExternalLink className="size-3" aria-hidden />
    </a>
  );
}

/** A way back to the top, then scroll room after the last step so it can reach the reading line. */
function Outro() {
  return (
    <footer className="pt-6 pb-[30vh]">
      <a
        href="#top"
        className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-700 shadow-sm transition-colors hover:border-stone-400 hover:bg-stone-50"
      >
        <ArrowUp className="size-4" aria-hidden />
        Back to start
      </a>
    </footer>
  );
}
