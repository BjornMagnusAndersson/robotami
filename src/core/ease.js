// @ts-check
/* Small maths for movement that feels right: every show (the delivery crate, the assembly bay) shapes its
   movements with these, from a plain 0–1 "how far along" number. */

/** 0 → 1 as t goes from a to b (and stays there). */
export const span = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
/** Fast at first, then slowing to a stop. */
export const easeOut = k => 1 - (1 - k) ** 3;
/** Slow at first, fast in the middle, slowing to a stop. */
export const smooth = k => k * k * (3 - 2 * k);
/** Overshoots a little and settles (a pop). */
export const pop = k => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;
