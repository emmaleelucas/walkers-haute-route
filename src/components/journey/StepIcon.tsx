import { Backpack, BedDouble, Bus, Footprints, Plane, PlaneLanding, TrainFrontTunnel } from "lucide-react";
import type { CSSProperties } from "react";
import type { StepKind } from "@/lib/journey";
import { KIND_COLOR } from "./colors";

const ICONS: Record<StepKind, typeof Plane> = {
  flight: Plane,
  arrive: PlaneLanding,
  bus: Bus,
  train: TrainFrontTunnel,
  prep: Backpack,
  walk: Footprints,
  night: BedDouble,
};

export function StepIcon({ kind, className = "", active }: { kind: StepKind; className?: string; active?: boolean }) {
  const Icon = ICONS[kind];
  return (
    <span
      className={`grid place-items-center rounded-full border transition-colors ${
        active ? "border-(--mode) bg-(--mode) text-white" : "border-stone-300 bg-[#f6f3ec] text-(--mode)"
      } ${className}`}
      style={{ "--mode": KIND_COLOR[kind] } as CSSProperties}
      aria-hidden
    >
      <Icon className="size-[45%]" strokeWidth={2} />
    </span>
  );
}
