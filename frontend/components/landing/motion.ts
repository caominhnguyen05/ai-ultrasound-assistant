/** One rhythm for the whole landing page (D111). Movements run as native browser animations
 *  (`motion/mini`), so they stay smooth while the page is busy. */

/** Starts quickly and settles softly. */
export const EASE = [0.22, 1, 0.36, 1] as const;

/** False without browser support or when the visitor asks for reduced motion: show the end result. */
export function motionAllowed() {
  return typeof Element.prototype.animate === "function"
    && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
