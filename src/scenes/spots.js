// @ts-check
/* ---------------------------------------------------------------
   Where Hannes points in the test hall at the things a lesson asks
   him to drive to: the taped line, the floor ring, the pins, a crate
   (a lesson step's `point: 'hall:tape'`, 'hall:ring', 'hall:pins',
   'hall:crate'). Only the sums are here, with plain numbers (x and z
   on the floor, y up) – src/scenes/testdrive.js turns the spot into a
   place on the screen. The toys stand where he left them (he may
   arrange his own hall), so the pins and crates are found where
   they are now, not where the hall was built.
   --------------------------------------------------------------- */

export const LESSON_RING = 2;            // the floor ring the lessons aim at: the one in the taped loop (LAYOUT.throwing.rings)
const FLOOR_CRATE = 1.3;                 // a crate whose middle is lower than this stands on the floor (not lifted, not on a pile)

/**
 * The spot on the taped line nearest to (x, z): the line is a rounded rectangle (`centre`, `half`: its half sides,
 * `round`: the corners' radius). Written into `at` as { x, z }.
 * @param {{ centre: number[], half: number[], round: number }} tape
 * @param {number} x
 * @param {number} z
 * @param {{ x: number, z: number }} at
 */
export function nearestOnTape({ centre, half, round }, x, z, at) {
  const dx = x - centre[0], dz = z - centre[1];
  const ix = half[0] - round, iz = half[1] - round;                       // (the straight parts' reach: the corners are round from here)
  const qx = Math.max(-ix, Math.min(ix, dx)), qz = Math.max(-iz, Math.min(iz, dz));
  const vx = dx - qx, vz = dz - qz, len = Math.hypot(vx, vz);
  if (len < 1e-6) {                                                         // inside the loop's straight middle: out through the nearest side
    const alongX = half[0] - Math.abs(dx) < half[1] - Math.abs(dz);
    at.x = centre[0] + (alongX ? Math.sign(dx || 1) * half[0] : dx);
    at.z = centre[1] + (alongX ? dz : Math.sign(dz || 1) * half[1]);
    return;
  }
  at.x = centre[0] + qx + vx / len * round;
  at.z = centre[1] + qz + vz / len * round;
}

/**
 * The middle of a set of toys' places ([x, y, z] each), or null for none: where Hannes points at the pins.
 * @param {{ x: number, y: number, z: number }[]} places
 * @param {{ x: number, y: number, z: number }} at
 */
export function middleOf(places, at) {
  if (!places.length) return null;
  at.x = at.y = at.z = 0;
  for (const p of places) { at.x += p.x; at.y += p.y; at.z += p.z; }
  at.x /= places.length; at.y /= places.length; at.z /= places.length;
  return at;
}

/**
 * The crate Hannes points at: of the crates in `places` ([x, y, z] each) the one nearest (x, z) – one on the floor before
 * one that is held or piled up (the one to stack on is on the floor while the other is in the fork). Null for none.
 * @param {{ x: number, y: number, z: number }[]} places
 * @param {number} x
 * @param {number} z
 */
export function nearestCrate(places, x, z) {
  let best = null, bestFar = Infinity;
  for (const p of places) {
    const far = Math.hypot(p.x - x, p.z - z) + (p.y < FLOOR_CRATE ? 0 : 1000);
    if (far < bestFar) { best = p; bestFar = far; }
  }
  return best;
}
