import { Backpack, BedDouble, Bus, Footprints, Plane, PlaneLanding, TrainFront } from "lucide-react";
import type { StepKind } from "@/lib/journey";

const ICONS: Record<StepKind, typeof Plane> = {
  flight: Plane,
  arrive: PlaneLanding,
  bus: Bus,
  train: TrainFront,
  prep: Backpack,
  walk: Footprints,
  night: BedDouble,
};

export function StepIcon({ kind, className = "", active }: { kind: StepKind; className?: string; active?: boolean }) {
  const Icon = ICONS[kind];
  return (
    <span
      className={`grid place-items-center rounded-full border transition-colors ${
        active ? "border-[#c9622f] bg-[#c9622f] text-white" : "border-stone-300 bg-[#f6f3ec] text-stone-500"
      } ${className}`}
      aria-hidden
    >
      <Icon className="size-[45%]" strokeWidth={2} />
    </span>
  );
}
