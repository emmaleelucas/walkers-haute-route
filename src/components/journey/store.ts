import type { Step } from "@/lib/journey";

/** What the client needs per step (the rest is rendered on the server). */
export type ClientStep = Pick<Step, "id" | "kind" | "title" | "meta" | "line" | "point" | "pins" | "day">;

export type JourneyState = { active: number | null; progress: number };

/** A tiny store so scroll updates reach the map without re-rendering React every frame. */
export function createJourneyStore() {
  let state: JourneyState = { active: null, progress: 0 };
  const subs = new Set<(s: JourneyState) => void>();
  return {
    get: () => state,
    set(next: JourneyState) {
      state = next;
      subs.forEach((f) => f(state));
    },
    subscribe(f: (s: JourneyState) => void) {
      subs.add(f);
      return () => void subs.delete(f);
    },
  };
}

export type JourneyStore = ReturnType<typeof createJourneyStore>;
