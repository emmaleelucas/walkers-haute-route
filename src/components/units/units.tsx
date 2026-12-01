import { num } from "@/lib/format";

/**
 * Unit-aware values render BOTH unit systems; CSS in globals.css hides the
 * inactive one based on <html data-units>. That keeps pages fully static and
 * avoids a flash of the wrong units before JavaScript runs.
 */

export const UNITS_STORAGE_KEY = "units";
export type Units = "imperial" | "metric";

/** Runs in <head> before paint; sets data-units from localStorage. */
export const unitsBootScript = `(function(){try{var u=localStorage.getItem("${UNITS_STORAGE_KEY}");if(u==="metric"||u==="imperial"){document.documentElement.dataset.units=u}}catch(e){}})();`;

type DualProps = { imperial: string; metric: string };

function Dual({ imperial, metric }: DualProps) {
  return (
    <>
      <span className="u-imperial">{imperial}</span>
      <span className="u-metric">{metric}</span>
    </>
  );
}

export function Distance({ mi, km, decimals = 2 }: { mi: number; km: number; decimals?: number }) {
  return <Dual imperial={`${num(mi, decimals)} mi`} metric={`${num(km, decimals)} km`} />;
}

export function Elevation({ ft, m }: { ft: number; m: number }) {
  // Metres keep the precision given in the stats file (e.g. 1,612.1 m).
  const mDecimals = Number.isInteger(m) ? 0 : 1;
  return <Dual imperial={`${num(ft)} ft`} metric={`${num(m, mDecimals)} m`} />;
}

/** Any pair of pre-written values, e.g. temperatures: <Unit imperial="54–59°F" metric="12–15°C" />. */
export function Unit({ imperial, metric }: DualProps) {
  return <Dual imperial={imperial} metric={metric} />;
}
