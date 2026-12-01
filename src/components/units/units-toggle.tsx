"use client";

import { useSyncExternalStore } from "react";
import { UNITS_STORAGE_KEY, type Units } from "@/components/units/units";
import { cn } from "@/lib/utils";

const listeners = new Set<() => void>();

function readUnits(): Units {
  return document.documentElement.dataset.units === "metric" ? "metric" : "imperial";
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function setUnits(next: Units) {
  document.documentElement.dataset.units = next;
  try {
    localStorage.setItem(UNITS_STORAGE_KEY, next);
  } catch {
    // Storage can be unavailable (private mode); the choice still applies to this page.
  }
  listeners.forEach((cb) => cb());
}

/** Read the current units in client components (e.g. charts). */
export function useUnits(): Units {
  return useSyncExternalStore(subscribe, readUnits, () => "imperial");
}

const OPTIONS: { value: Units; label: string; name: string }[] = [
  { value: "imperial", label: "mi/ft", name: "Miles and feet" },
  { value: "metric", label: "km/m", name: "Kilometres and metres" },
];

export function UnitsToggle({ className }: { className?: string }) {
  const units = useUnits();
  return (
    <div role="radiogroup" aria-label="Units" className={cn("flex rounded-full border border-border p-0.5 text-xs font-medium", className)}>
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={units === o.value}
          aria-label={o.name}
          onClick={() => setUnits(o.value)}
          className={cn(
            "rounded-full px-2.5 py-1 transition-colors",
            units === o.value ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
