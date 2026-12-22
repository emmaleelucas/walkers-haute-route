"use client";
/*
 * The card morphs, from the Lofoten site (Dec 17, 2026): side by side (lg), opening a day morphs its card into the open
 * day's head; going back morphs the head back into its card. And the cards' drawn, sliding arrow.
 */
import { ArrowRightIcon } from "lucide-react";

/** The corner menu's morph spring, for the cards' morphs. */
export const MORPH = { type: "spring", stiffness: 240, damping: 30 } as const;

/**
 * The cards' arrow (Dec 17, 2026, from the morph lab): a drawn arrow in an ink circle. On its card's hover (the card is a `group`) the
 * arrow slides out to the right as a second one slides in from the left, and the circle shifts to the link colour.
 * className places it.
 */
export function TileArrow({
  className = "",
  light = false,
  paper = false,
  small = false,
  still = false,
  arrowClass = "",
}: {
  className?: string;
  light?: boolean;
  paper?: boolean;
  small?: boolean;
  still?: boolean;
  /** More classes for the arrows themselves (a wide button puts them at its right end). */
  arrowClass?: string;
}) {
  // light: on a dark button, a white circle with an ink arrow, turning the link colour with a white arrow on hover.
  // paper: the same in the page's off-white, on a white row (Dec 18, 2026, the Hjelp 113 link).
  // still: one arrow that neither slides nor changes colour (the corner menu, Dec 17, 2026).
  // small: a 24px circle, for a button's end (Dec 17, 2026: 32px made the buttons too tall).
  // Written out whole, so Tailwind finds them.
  const out = small ? "group-hover:translate-x-6 group-focus-visible:translate-x-6" : "group-hover:translate-x-10 group-focus-visible:translate-x-10";
  const back = small ? "-translate-x-6" : "-translate-x-10";
  const arrow = `absolute inset-0 m-auto ${small ? "size-3.5" : "size-[18px]"} transition-transform duration-300 ease-out ${arrowClass}`;
  const tone = still
    ? light
      ? "bg-[var(--lab-on-ink)] text-[var(--lab-ink)]"
      : "bg-[var(--lab-ink)] text-[var(--lab-on-ink)]"
    : paper
    ? "bg-[var(--lab-paper)] text-[var(--lab-ink)] group-hover:bg-[var(--lab-link)] group-hover:text-[var(--lab-on-ink)] group-focus-visible:bg-[var(--lab-link)] group-focus-visible:text-[var(--lab-on-ink)]"
    : light
    ? "bg-[var(--lab-on-ink)] text-[var(--lab-ink)] group-hover:bg-[var(--lab-link)] group-hover:text-[var(--lab-on-ink)] group-focus-visible:bg-[var(--lab-link)] group-focus-visible:text-[var(--lab-on-ink)]"
    : "bg-[var(--lab-ink)] text-[var(--lab-on-ink)] group-hover:bg-[var(--lab-link)] group-focus-visible:bg-[var(--lab-link)]";
  return (
    <span aria-hidden className={`block ${small ? "size-6" : "size-10"} shrink-0 ${className}`}>
      <span className={`relative block size-full overflow-hidden rounded-full transition-colors duration-300 ${tone}`}>
        <ArrowRightIcon strokeWidth={1.75} className={still ? arrow : `${arrow} ${out}`} />
        {/* The one sliding in is unseen until then (a wide button doesn't hide it as a circle does). */}
        {!still && (
          <ArrowRightIcon
            strokeWidth={1.75}
            className={`${arrow} ${back} opacity-0 transition-[transform,opacity] group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100`}
          />
        )}
      </span>
    </span>
  );
}
