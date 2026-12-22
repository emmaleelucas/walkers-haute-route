import type { FocusEvent, PointerEvent } from "react";

/*
 * A card's map highlight on hover or keyboard focus, never on a tap (Dec 17, 2026). On a phone a tap fires
 * mouseenter and focus before the click; changing the page then makes iOS hold the click back, so a card took two
 * taps to open. Only a real mouse's pointer and keyboard focus (:focus-visible) count here.
 */
export function mouseOnly(f: () => void) {
  return (e: PointerEvent) => {
    if (e.pointerType === "mouse") f();
  };
}

export function keyboardOnly(f: () => void) {
  return (e: FocusEvent<HTMLElement>) => {
    if (e.currentTarget.matches(":focus-visible")) f();
  };
}
