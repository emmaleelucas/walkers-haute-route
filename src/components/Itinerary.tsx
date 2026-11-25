"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { ITINERARY, STOPS, type ItineraryItem, type Lodging } from "@/data/trip";
import { formatDate, ftToM, miToKm, n0, n1 } from "@/lib/units";
import type { Focus } from "./RouteMap";

const RouteMap = dynamic(() => import("./RouteMap"), {
  ssr: false,
  loading: () => <div className="h-[260px] w-full animate-pulse rounded-2xl bg-stone-200 sm:h-[340px]" />,
});

function StatusPill({ status }: { status?: string }) {
  if (!status) return null;
  const pending = status !== "Booked";
  return (
    <span
      className={`ml-2 rounded-full px-2 py-0.5 text-xs ${
        pending ? "bg-orange-100 text-orange-900" : "bg-emerald-100 text-emerald-900"
      }`}
    >
      {status}
    </span>
  );
}

function Stay({ stay }: { stay: Lodging }) {
  return (
    <div className="mt-2 border-t border-stone-200 pt-2 text-sm">
      🛏{" "}
      <b>
        {stay.url ? (
          <a className="text-emerald-800 underline" href={stay.url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
            {stay.name}
          </a>
        ) : (
          stay.name
        )}
      </b>
      {stay.kind && <> · {stay.kind}</>}
      {stay.meals && <> · {stay.meals}</>}
      <StatusPill status={stay.status} />
      {(stay.address || stay.phone) && (
        <details className="mt-1 text-stone-600" onClick={(e) => e.stopPropagation()}>
          <summary className="cursor-pointer">Contact details</summary>
          {stay.address && <div>{stay.address}</div>}
          {stay.phone && <div>☎ {stay.phone}</div>}
        </details>
      )}
    </div>
  );
}

function Card({ item, active, onSelect }: { item: ItineraryItem; active: boolean; onSelect: () => void }) {
  const base = "cursor-pointer rounded-2xl border p-4 transition hover:shadow-md";
  const state = active ? "border-emerald-700 ring-2 ring-emerald-700/25" : "border-stone-200";

  if (item.type === "hike") {
    return (
      <article onClick={onSelect} className={`${base} ${state} bg-white`}>
        <div className="flex items-center gap-2 text-sm text-stone-500">
          <span className="rounded-full bg-emerald-800 px-2.5 py-0.5 text-xs text-white">Day {item.day}</span>
          {formatDate(item.date)}
        </div>
        <h3 className="mt-1 text-lg font-semibold">
          {STOPS[item.from].name} → {STOPS[item.to].name}
        </h3>
        <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-sm text-stone-500">
          <span><b className="text-stone-900">{n1(item.mi)} mi</b> / {n1(miToKm(item.mi))} km</span>
          <span>↑ <b className="text-stone-900">{n0(item.ascentFt)} ft</b> / {n0(ftToM(item.ascentFt))} m</span>
          <span>↓ <b className="text-stone-900">{n0(item.descentFt)} ft</b> / {n0(ftToM(item.descentFt))} m</span>
        </div>
        <p className="mt-1 text-sm text-stone-500">{item.note}</p>
        <Stay stay={item.stay} />
      </article>
    );
  }

  return (
    <article onClick={onSelect} className={`${base} ${state} border-dashed bg-[#fbf9f3]`}>
      <div className="flex items-center gap-2 text-sm text-stone-500">
        <span className="rounded-full bg-orange-700 px-2.5 py-0.5 text-xs text-white">Travel</span>
        {formatDate(item.date)}
      </div>
      <h3 className="mt-1 text-lg font-semibold">
        {item.icon} {item.title}
      </h3>
      <p className="mt-1 text-sm text-stone-500">{item.detail}</p>
      {item.stay && <Stay stay={item.stay} />}
    </article>
  );
}

export default function Itinerary() {
  const [activeId, setActiveId] = useState<string | null>(null);
  const active = ITINERARY.find((i) => i.id === activeId);
  const focus: Focus | null = active && (active.type === "hike" || active.mapped) ? { from: active.from, to: active.to } : null;

  return (
    <>
      <div className="sticky top-0 z-[1000] -mt-6 bg-[#f6f3ec] pb-2">
        <RouteMap focus={focus} />
        <p className="px-1 pt-1.5 text-xs text-stone-500">
          Tap a day to see it on the map. Lines are approximate, not the exact trail.
        </p>
      </div>
      <section className="mt-4 flex flex-col gap-3">
        {ITINERARY.map((item) => (
          <Card
            key={item.id}
            item={item}
            active={item.id === activeId}
            onSelect={() => {
              setActiveId(item.id);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        ))}
      </section>
    </>
  );
}
