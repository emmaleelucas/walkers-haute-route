import type { Metadata } from "next";
import { ExternalLink, Map as MapIcon } from "lucide-react";
import { JourneyScroll } from "@/components/journey/JourneyScroll";
import { DayStats } from "@/components/journey/DayStats";
import { StayInfo } from "@/components/journey/StayInfo";
import { StepIcon } from "@/components/journey/StepIcon";
import type { ClientStep } from "@/components/journey/store";
import { HIKE_DAYS } from "@/data/trip";
import { places, stepCounts, steps, type Chapter, type Step } from "@/lib/journey";
import { formatDate, n0, n1 } from "@/lib/units";

export const metadata: Metadata = {
  title: "Walker's High Route 2027",
  description: "Kansas City to the Alps and back, step by step. Scroll, and the map follows.",
};

const CHAPTERS: { id: Chapter; title: string; blurb: string }[] = [
  { id: "there", title: "Getting there", blurb: "Kansas City to Chamonix" },
  { id: "crossing", title: "Walker's High Route", blurb: `${HIKE_DAYS.length} days on foot, Chamonix to Zermatt` },
  { id: "home", title: "Getting home", blurb: "Zermatt back to Kansas City" },
];

const clientSteps: ClientStep[] = steps.map(({ id, kind, title, meta, line, point, pins, day }) => ({ id, kind, title, meta, line, point, pins, day }));

const mi = HIKE_DAYS.reduce((s, d) => s + d.mi, 0);
const up = HIKE_DAYS.reduce((s, d) => s + d.ascentFt, 0);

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
              <p className="text-xs font-medium tracking-widest text-[#c9622f] uppercase">{c.blurb}</p>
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
                      {day && <span className="ml-2 rounded-full bg-emerald-800 px-2 py-0.5 text-xs text-white">Day {day}</span>}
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
    <header className="pt-10 pb-[20vh] lg:pt-16 lg:pb-[35vh]">
      <p className="text-xs font-medium tracking-widest text-[#c9622f] uppercase">Aug 24 – Sep 8, 2027</p>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight sm:text-5xl">Walker&apos;s High Route</h1>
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
          className={`relative mt-0.5 size-9 self-start ${travel ? "sticky top-[calc(44vh+3rem)] lg:top-[40vh]" : ""} group-data-[current]:border-[#c9622f] group-data-[current]:bg-[#c9622f] group-data-[current]:text-white`}
        />
      </div>

      {/* content */}
      <div className={`pt-1.5 pb-10 ${travel ? "sticky top-[calc(44vh+3rem)] self-start lg:top-[40vh]" : ""}`}>
        <h4 className="font-medium text-stone-500 transition-colors group-data-[current]:text-stone-900">{step.title}</h4>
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

function Outro() {
  return (
    <footer className="pt-10 pb-[30vh]">
      <p className="text-3xl font-semibold tracking-tight">Home.</p>
      <p className="mt-2 text-stone-600">
        {HIKE_DAYS.length} days on foot, {n1(mi)} mi and {n0(up)} ft of climbing, between {stepCounts.flights} flights.
      </p>
    </footer>
  );
}
