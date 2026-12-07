// @ts-check
/* ---------------------------------------------------------------
   The belts (D-148): a shiny championship belt for each opponent of
   the roster (src/arena/roster.js), won the first time his robot
   beats that opponent – in any number of tries. Nothing counts the
   losses and nothing is ever taken away: a belt won stays that
   robot's for good. Each belt is its opponent's own – its strap in
   the opponent's gem, its plates in a metal up the ladder (Kubbur
   steel, Krabbi chrome, Flippi – the champion – gold) and a jewel
   in the middle plate.
   The save keeps them per robot (fights.belts: robot id → the
   opponents' ids it has beaten, in the order it won them). Ids are
   saved: never rename one.
   His robot wears its best belt in the ring (src/gfx/belt.js) and
   the garage shelf shows them all by its name (src/ui/garage.js).
   --------------------------------------------------------------- */

/**
 * The belts in the ladder's order (the last one is the champion's): opponent id → { strap (a gem key), plate (a metal
 * key), jewel (a gem key) } – keys of src/gfx/paint.js GEMS and METALS.
 * @type {Record<string, { strap: string, plate: string, jewel: string }>}
 */
export const BELTS = {
  kubbur: { strap: 'ruby', plate: 'steel', jewel: 'aquamarine' },
  krabbi: { strap: 'topaz', plate: 'chrome', jewel: 'ruby' },
  flippi: { strap: 'sapphire', plate: 'gold', jewel: 'citrine' },
};
const LADDER = Object.keys(BELTS);
const MOST = 200;                        // the save keeps the belts of at most this many robots (far more than the garage holds)

/**
 * The belts robot `id` has won, in the ladder's order (Kubbur's first, the champion's last).
 * @param {{ belts: Record<string, string[]> }} fights the save's fight state
 * @param {string} id
 */
export const beltsOf = (fights, id) => LADDER.filter(foe => fights.belts[id]?.includes(foe));

/**
 * The belt robot `id` wears in the ring: its best one (the highest up the ladder), or null when it has none.
 * @param {{ belts: Record<string, string[]> }} fights
 * @param {string} id
 */
export const wornBelt = (fights, id) => beltsOf(fights, id).at(-1) ?? null;

/**
 * Robot `id` has just beaten opponent `foe`: its belt is the robot's now, if it wasn't already. Returns true when the belt
 * is new (the first time it beat that one) – the caller saves.
 * @param {{ belts: Record<string, string[]> }} fights
 * @param {string} id
 * @param {string} foe
 */
export function winBelt(fights, id, foe) {
  if (!BELTS[foe] || fights.belts[id]?.includes(foe)) return false;
  (fights.belts[id] ??= []).push(foe);
  return true;
}

/**
 * The belts as read from a save, made safe: robot ids and opponent ids that look like ids (one this version doesn't know
 * is kept: a newer game's opponent), each once. A save from before the belts has none.
 * @param {unknown} d
 * @returns {Record<string, string[]>}
 */
export function cleanBelts(d) {
  /** @type {Record<string, string[]>} */
  const belts = {};
  if (!d || typeof d !== 'object' || Array.isArray(d)) return belts;
  const id = /^[A-Za-z0-9_-]{1,40}$/;
  for (const [robot, won] of Object.entries(d).slice(0, MOST)) {
    if (!id.test(robot) || robot === '__proto__' || !Array.isArray(won)) continue;
    const kept = [...new Set(won.filter(f => typeof f === 'string' && /^[a-z0-9-]{1,20}$/.test(f)))].slice(0, 20);
    if (kept.length) belts[robot] = kept;
  }
  return belts;
}
