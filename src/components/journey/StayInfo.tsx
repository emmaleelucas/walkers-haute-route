import { BedDouble, BedSingle, Coffee, Hotel, MountainSnow, UtensilsCrossed, type LucideIcon } from "lucide-react";
import type { Lodging, LodgingKind } from "@/data/trip";
import { MEAL_COLOR } from "./colors";

// Lodging type (hut or hotel) and meals as small icon chips. Add a type or meal plan here when the data gains one.

const TYPES: Record<LodgingKind, LucideIcon> = {
  Hut: MountainSnow,
  Hotel: Hotel,
};

type Meal = { icon: LucideIcon; label: string; included: boolean };
const MEALS: Record<string, Meal[]> = {
  "Half board": [
    { icon: Coffee, label: "Breakfast", included: true },
    { icon: UtensilsCrossed, label: "Dinner", included: true },
  ],
  Breakfast: [{ icon: Coffee, label: "Breakfast", included: true }],
  "Breakfast available": [{ icon: Coffee, label: "Breakfast extra", included: false }],
};

export function StayInfo({ stay }: { stay: Lodging }) {
  const TypeIcon = stay.kind ? (TYPES[stay.kind] ?? BedDouble) : undefined;
  const meals = stay.meals ? (MEALS[stay.meals] ?? []) : [];
  const RoomIcon = stay.room === "Dorm" ? BedSingle : BedDouble;
  if (!TypeIcon && !stay.room && !meals.length) return null;
  return (
    <ul className="mt-2.5 flex flex-wrap gap-1.5 text-xs" aria-label="Lodging and meals">
      {TypeIcon && (
        <li className="flex items-center gap-1 rounded-full border border-stone-300 bg-white px-2 py-1 text-stone-700">
          <TypeIcon className="size-3.5" aria-hidden />
          {stay.kind}
        </li>
      )}
      {stay.room && (
        <li className="flex items-center gap-1 rounded-full border border-stone-300 bg-white px-2 py-1 text-stone-700">
          <RoomIcon className="size-3.5" aria-hidden />
          {stay.room}
        </li>
      )}
      {meals.map(({ icon: Icon, label, included }) => (
        <li
          key={label}
          className={`flex items-center gap-1 rounded-full px-2 py-1 ${included ? "" : "border border-dashed border-stone-300 text-stone-500"}`}
          style={included ? { background: MEAL_COLOR.bg, color: MEAL_COLOR.text } : undefined}
          title={included ? `${label} included` : `${label}, not included`}
        >
          <Icon className="size-3.5" aria-hidden />
          {label}
          <span className="sr-only">{included ? " included" : ", not included"}</span>
        </li>
      ))}
    </ul>
  );
}
