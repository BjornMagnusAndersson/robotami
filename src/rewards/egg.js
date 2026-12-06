// @ts-check
/* ---------------------------------------------------------------
   The letter hunt: six small glowing letters hidden in odd places
   around the game. Tapped, a letter flies into his holder; once all
   six are found they spell a name, and Hannes unfolds it the way he
   unfolds his own (the words: T.egg.words) – with fireworks and a
   paint nobody else has (EGG_PAINT).
   A letter is data:
     { id, letter, colour, place, spot?, size? }
   id      saved in his save when he finds it – NEVER rename or reuse
   letter  what it shows; colour its own glow (a number)
   place   where it hides: 'shop', 'hall' or 'lab' (a 3D letter at
           `spot` [x, y, z] in that place, `size` units tall), or a
           screen of the workshop: 'paint' or 'garage' (a letter on
           the page at the panel's corner: CORNERS in src/ui/egg.js)
   Hints (one at a time, never pressure): after HINT_AFTER play
   sessions without a find, Hannes may say where one missing letter
   glints – the next one in order after the last he hinted at. A find
   or a hint starts the count again.
   Plain data and plain functions (no page, no clock), so they are
   unit-tested in Node.
   --------------------------------------------------------------- */

export const HINT_AFTER = 3;             // play sessions without a find before Hannes hints
export const EGG_PAINT = 'magnad-gold';  // the paint all six letters unlock (a gem coat: src/gfx/paint.js) – never rename

/**
 * The six letters, in the order they spell. Their spots were picked by looking (screenshots of each place on the iPad
 * and on phones): out of the first view, seen with a short turn of the camera or while he plays there – never behind a
 * menu or the grown-up gate.
 * @type {{ id: string, letter: string, colour: number, place: 'shop' | 'hall' | 'lab' | 'paint' | 'garage', spot?: [number, number, number], size?: number }[]}
 */
export const LETTERS = [
  { id: 'm', letter: 'M', colour: 0xff4f7a, place: 'shop', spot: [16.4, 1.0, -12.3], size: 1.5 },     // in a slot of the right parts rack
  { id: 'a', letter: 'A', colour: 0xffa526, place: 'hall', spot: [-14.5, 1.1, 14.3], size: 1.6 },     // behind the crate tower (pushed away: in plain view)
  { id: 'g', letter: 'G', colour: 0xffe04a, place: 'hall', spot: [-8.4, 1.1, 23.0], size: 1.6 },      // at the back of the garden, behind a flower
  { id: 'n', letter: 'N', colour: 0x4dff9a, place: 'lab', spot: [-14.1, 3.3, -2.3], size: 1.2 },       // behind a screen of the left desk
  { id: 'u', letter: 'U', colour: 0x3fd8ff, place: 'paint' },                                // at a corner of the paint panel
  { id: 's', letter: 'S', colour: 0xb07bff, place: 'garage' },                              // on top of the garage shelf
];

/** The letter with this id, or undefined. @param {string} id */
export const letterById = id => LETTERS.find(l => l.id === id);

/** The hunt as a new save has it: nothing found, no sessions counted, no hint given. @returns {EggHunt} */
export const freshEgg = () => ({ found: [], since: 0, hinted: '' });

/**
 * The hunt from whatever a save holds (anything): a damaged or strange value falls back to its default. A found id
 * this version doesn't know is kept (a save from a newer game).
 * @param {any} d
 * @returns {EggHunt}
 */
export function cleanEgg(d) {
  const egg = freshEgg();
  if (d === null || typeof d !== 'object' || Array.isArray(d)) return egg;
  const ID = /^[a-z0-9-]{1,12}$/;
  if (Array.isArray(d.found)) egg.found = [...new Set(d.found.filter(id => typeof id === 'string' && ID.test(id)))].slice(0, 40);
  if (Number.isFinite(d.since) && d.since > 0) egg.since = Math.min(999, Math.floor(d.since));
  if (typeof d.hinted === 'string' && ID.test(d.hinted)) egg.hinted = d.hinted;
  return egg;
}

/** True once he has found every letter. @param {EggHunt} egg */
export const complete = egg => LETTERS.every(l => egg.found.includes(l.id));

/**
 * He tapped letter `id`. Returns { egg: the hunt after it, fresh: true when it is a new find (a letter found already,
 * or one this game doesn't have, changes nothing), complete: true only for the find that completes the name }.
 * @param {EggHunt} egg
 * @param {string} id
 */
export function findLetter(egg, id) {
  if (!letterById(id) || egg.found.includes(id)) return { egg, fresh: false, complete: false };
  const next = { ...egg, found: [...egg.found, id], since: 0 };
  return { egg: next, fresh: true, complete: complete(next) };
}

/** A new play session began: counted while letters are still missing (for the hints). @param {EggHunt} egg @returns {EggHunt} */
export const played = egg => (complete(egg) ? egg : { ...egg, since: egg.since + 1 });

/**
 * The letter Hannes may hint at now, or null: only after HINT_AFTER sessions without a find (or a hint), and the next
 * missing letter after the one he hinted at last (round again from the start).
 * @param {EggHunt} egg
 */
export function hintDue(egg) {
  if (complete(egg) || egg.since < HINT_AFTER) return null;
  const from = LETTERS.findIndex(l => l.id === egg.hinted) + 1;
  const turn = [...LETTERS.slice(from), ...LETTERS.slice(0, from)];
  return turn.find(l => !egg.found.includes(l.id)) ?? null;
}

/** Hannes hinted at letter `id`: the count starts again. @param {EggHunt} egg @param {string} id @returns {EggHunt} */
export const hinted = (egg, id) => ({ ...egg, since: 0, hinted: id });

/** The letter of his last hint while it is still missing (a tap on the holder says it again), or null. @param {EggHunt} egg */
export const lastHint = egg => (egg.found.includes(egg.hinted) ? null : letterById(egg.hinted) ?? null);

/**
 * True while the hunt keeps a paint locked: the hunt's own paint, until every letter is found (slot and key as in a
 * gift's `gives`, src/rewards/gifts.js).
 * @param {EggHunt} egg
 * @param {string} slot
 * @param {string} key
 */
export const eggLocks = (egg, slot, key) => slot === 'gem' && key === EGG_PAINT && !complete(egg);
