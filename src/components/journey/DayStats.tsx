import { Mountain, Route, TrendingDown, TrendingUp } from "lucide-react";
import type { Step } from "@/lib/journey";
import { n0, n1 } from "@/lib/units";

type Stats = NonNullable<Step["stats"]>;

/**
 * A trail day's numbers stacked as a list.
 * Underneath is the day's elevation profile, which
 * fills in as you scroll (JourneyScroll sets --p on the current step).
 */
export function DayStats({ stats }: { stats: Stats }) {
  const items = [
    { icon: Route, label: "Distance", value: `${n1(stats.mi)} mi` },
    { icon: TrendingUp, label: "Ascent", value: `${n0(stats.upFt)} ft` },
    { icon: TrendingDown, label: "Descent", value: `${n0(stats.downFt)} ft` },
    ...(stats.high
      ? [{ icon: Mountain, label: "High point", value: `${n0(stats.high.ft)} ft`, sub: stats.high.name }]
      : []),
  ];
  return (
    <div className="mt-4">
      <dl className="divide-y divide-stone-200 border-y border-stone-200">
        {items.map(({ icon: Icon, label, value, ...rest }) => (
          <div key={label} className="grid grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center gap-x-3 py-3">
            <span className="grid size-7 place-items-center rounded-full bg-stone-200/70 text-stone-500 transition-colors group-data-[current]:bg-emerald-800/10 group-data-[current]:text-emerald-800">
              <Icon className="size-4" aria-hidden />
            </span>
            <dt className="min-w-0">
              <span className="block text-sm text-stone-600">{label}</span>
              {"sub" in rest && rest.sub && <span className="block truncate text-xs text-stone-400">{rest.sub}</span>}
            </dt>
            <dd className="text-right text-lg font-semibold text-stone-900 tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {stats.profile && <Profile points={stats.profile} high={stats.high} />}
    </div>
  );
}

/** Elevation along the day, with its high point marked and your progress filled in. */
function Profile({ points, high }: { points: [number, number][]; high?: Stats["high"] }) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const [x0, x1] = [xs[0], xs.at(-1)!];
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const pad = (hi - lo) * 0.12 || 100;
  const X = (x: number) => ((x - x0) / (x1 - x0 || 1)) * 100;
  const Y = (y: number) => 100 - ((y - lo + pad) / (hi - lo + pad * 2)) * 100;
  const line = points.map(([x, y], i) => `${i ? "L" : "M"}${X(x).toFixed(2)},${Y(y).toFixed(2)}`).join("");
  const area = `${line}L100,100L0,100Z`;
  const top = points.reduce((a, b) => (b[1] > a[1] ? b : a));
  const [tx, ty] = [X(top[0]), Y(top[1])];

  return (
    <figure className="mt-10">
      <div className="relative h-28 text-stone-400 transition-colors group-data-[current]:text-emerald-800">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
          <path d={area} fill="currentColor" opacity={0.12} />
          <path d={line} fill="none" stroke="currentColor" strokeWidth={1.75} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        </svg>
        {/* The part you've scrolled through, in the map's accent colour. Only on the current day. */}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 hidden h-full w-full overflow-visible group-data-[current]:block"
          style={{ clipPath: "inset(-10% calc((1 - var(--p, 0)) * 100%) -10% -10%)" }}
          aria-hidden
        >
          <path d={area} fill="#3f7a4f" opacity={0.18} />
          <path d={line} fill="none" stroke="#3f7a4f" strokeWidth={2.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        </svg>
        <span
          aria-hidden
          className="absolute inset-y-0 hidden w-px bg-[#3f7a4f]/50 group-data-[current]:block"
          style={{ left: "calc(var(--p, 0) * 100%)" }}
        />
        <span className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#3f7a4f] ring-2 ring-[#f6f3ec]" style={{ left: `${tx}%`, top: `${ty}%` }} aria-hidden />
        {high?.name && (
          <span
            className={`absolute -translate-y-[calc(100%+0.4rem)] text-xs font-medium whitespace-nowrap text-stone-600 ${tx > 70 ? "-translate-x-full" : tx < 30 ? "" : "-translate-x-1/2"}`}
            style={{ left: `${tx}%`, top: `${ty}%` }}
            aria-hidden
          >
            {high.name}
          </span>
        )}
      </div>
      <div aria-hidden className="mt-1 flex justify-between text-[11px] text-stone-400 tabular-nums">
        <span>0 mi</span>
        <span>{n1(x1)} mi</span>
      </div>
      <figcaption className="sr-only">
        Elevation profile. Highest point {high?.name ? `${high.name}, ` : ""}
        {n0(high?.ft ?? top[1])} ft.
      </figcaption>
    </figure>
  );
}
