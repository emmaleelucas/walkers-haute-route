"use client";

import { Layers } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { MapType } from "./themes";

/**
 * The basemap switcher, Google Maps-style: a button showing the current map, opening a card of map tiles, each a
 * small preview of that map over the Alps (from the Mapbox Static Images API, see themes.ts).
 */
export function MapTypePicker({ maps, value, onChange }: { maps: MapType[]; value: string; onChange: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const current = maps.find((m) => m.id === value) ?? maps[0];

  // Close on a click outside or Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={`Map type: ${current.name}`}
        className="flex items-center gap-2 rounded-xl bg-background py-1 pr-3 pl-1 text-xs font-medium shadow-md"
      >
        <Thumb map={current} className="h-7 w-10 rounded-lg" />
        {current.name}
      </button>
      {open && (
        <div className="absolute top-full right-0 z-10 mt-1.5 rounded-2xl bg-background p-3 shadow-lg">
          <p className="mb-2 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Map type</p>
          <div className="flex gap-2.5">
            {maps.map((m) => {
              const on = m.id === value;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onChange(m.id);
                  }}
                  aria-pressed={on}
                  className="group flex w-[72px] flex-col items-center gap-1.5 text-xs font-medium"
                >
                  <Thumb
                    map={m}
                    className={cn(
                      "h-12 w-[72px] rounded-xl ring-offset-2 ring-offset-background transition-shadow",
                      on ? "ring-2 ring-foreground" : "ring-1 ring-border group-hover:ring-foreground/40",
                    )}
                  />
                  <span className={on ? "text-foreground" : "text-muted-foreground group-hover:text-foreground"}>{m.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function Thumb({ map, className }: { map: MapType; className?: string }) {
  if (!map.preview)
    return (
      <span className={cn("grid place-items-center bg-muted text-muted-foreground", className)} aria-hidden>
        <Layers className="size-3.5" />
      </span>
    );
  // eslint-disable-next-line @next/next/no-img-element -- tiny fixed thumbnails; next/image adds nothing here
  return <img src={map.preview} alt="" width={144} height={96} className={cn("object-cover", className)} />;
}
