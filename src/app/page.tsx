import Link from "next/link";
import Itinerary from "@/components/Itinerary";
import { HIKE_DAYS } from "@/data/trip";
import { ftToM, miToKm, n0, n1 } from "@/lib/units";

export default function Home() {
  const mi = HIKE_DAYS.reduce((s, d) => s + d.mi, 0);
  const up = HIKE_DAYS.reduce((s, d) => s + d.ascentFt, 0);
  const down = HIKE_DAYS.reduce((s, d) => s + d.descentFt, 0);

  const totals = [
    { big: `${n1(mi)} mi / ${n1(miToKm(mi))} km`, label: "distance" },
    { big: `${n0(up)} ft / ${n0(ftToM(up))} m`, label: "total ascent" },
    { big: `${n0(down)} ft / ${n0(ftToM(down))} m`, label: "total descent" },
    { big: `${HIKE_DAYS.length} days`, label: "on trail" },
  ];

  return (
    <>
      <header className="bg-gradient-to-br from-[#264d3a] to-[#3d7a5a] px-5 pb-12 pt-12 text-center text-white">
        <p className="text-xs uppercase tracking-[0.12em] opacity-80">Aug 24 – Sep 8, 2027</p>
        <h1 className="my-1.5 text-4xl font-bold sm:text-5xl">Walker&apos;s Haute Route</h1>
        <p className="mb-5 text-lg opacity-90">Chamonix, France → Zermatt, Switzerland</p>
        <div className="flex flex-wrap justify-center gap-2.5">
          {totals.map((t) => (
            <div key={t.label} className="rounded-xl bg-white/15 px-3.5 py-2 text-sm">
              <b className="block text-base">{t.big}</b>
              {t.label}
            </div>
          ))}
        </div>
        <Link href="/journey" className="mt-6 inline-block rounded-full bg-white px-4 py-2 text-sm font-medium text-[#264d3a] shadow-sm hover:bg-white/90">
          Scroll the whole journey →
        </Link>
      </header>
      <main className="mx-auto max-w-3xl px-4 pb-16 pt-0">
        <div className="pt-6">
          <Itinerary />
        </div>
        <footer className="mt-8 text-center text-sm text-stone-500">
          Mobile signal is patchy in the mountains. Ask Emma for the best way to reach us.
        </footer>
      </main>
    </>
  );
}
