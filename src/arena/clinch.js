// @ts-check
/* ---------------------------------------------------------------
   Clinches (the owner, 7 Dec: "they clashed, got stuck and both just
   tried to push and nothing much happened – very anticlimactic"): two
   robots that touch and neither has roamed further than `spread` units
   in the last `window` steps are in a clinch – one that shoves the
   other on goes further than that, one that jiggles on the spot,
   forwards and back, doesn't. The brains break one off when they run
   out of patience (src/arena/brain.js), and the referee parts what
   they can't undo (src/arena/bout.js). Pure.
   --------------------------------------------------------------- */

/** What makes a clinch: the steps watched (1 s) and the furthest places a robot has been at may be apart (units). */
export const CLINCH = { window: 60, spread: 2 };

/**
 * Where a robot has been over its last `size` steps: add(x, z) every step, spread() = how far apart the places it has
 * been at are (the diagonal of the box round them; Infinity until it has been watched that long), clear() starts over.
 * @param {number} size
 */
export function createTrail(size) {
  const xs = new Float64Array(size), zs = new Float64Array(size);
  let n = 0;
  return {
    /** Note where the robot is now. */
    add(x, z) { xs[n % size] = x; zs[n % size] = z; n++; },
    /** Forget where it has been (it was moved by hand: the places before don't count). */
    clear() { n = 0; },
    /** How far the places of the last `size` steps reach (the box round them, corner to corner). */
    spread() {
      if (n < size) return Infinity;
      return Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
    },
  };
}
