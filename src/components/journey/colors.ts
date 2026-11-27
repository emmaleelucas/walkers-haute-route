import type { StepKind } from "@/lib/journey";

/** Each way of travelling has its own colour, shared by the map (lines, moving dot, pins, legend) and the timeline icons. */
export const MODE_COLORS = {
  walk: "#3f7a4f",
  /** Trains and buses share a colour; their lines differ by dash. */
  ground: "#80868d",
  flight: "#2f6fa3",
  stay: "#b4532a",
} as const;

/** Meal chips (breakfast, dinner): a warm ochre, as a pale fill with dark text. */
export const MEAL_COLOR = { bg: "#f6ebd2", text: "#7a5512" } as const;

export const KIND_COLOR: Record<StepKind, string> = {
  walk: MODE_COLORS.walk,
  night: MODE_COLORS.stay,
  train: MODE_COLORS.ground,
  bus: MODE_COLORS.ground,
  prep: MODE_COLORS.ground,
  flight: MODE_COLORS.flight,
  arrive: MODE_COLORS.flight,
};
