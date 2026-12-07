// @ts-check
/* ---------------------------------------------------------------
   Hannes's wish of the day: once a day Hannes has one small wish
   ("Geturðu keyrt upp brekkuna?") – a reason to come back, never
   pressure. No streaks, no "you missed a day", no timer, nothing to
   earn: done, Hannes is delighted; ignored, nothing happens (P11).
   A wish is data:
     { id, band, needs?, hall? | shop? }
   id     saved in his save – NEVER rename or reuse one. Its line is
          T.hannesSays['wish' + Id] (≤ 7 words) and what he did, for
          Námsferill, T.report.wishes[id]
   band   1 easy, 2 a bit harder, 3 harder still: the first wishes
          are easy ones (bandFor)
   needs  the parts it needs, each an id or a list of ids (any of
          them): offered only when he has them (a part no longer kept
          back – keptBack in gifts.js – or one already on his robots)
   toys   the hall's props it needs (Brautasmiðja: the ones he may take
          away – ids as in LAYOUT.arrange.props), each an id or a list of
          ids (any of them): offered only while they stand in his hall;
          a wish already told stays when he takes its prop away, and
          can be done again when he puts it back
   hall   feats => true once the test hall saw it done (feats: what
          the hall can see for sure, src/sim/feats.js)
   shop   (built, before) => true when a change in the workshop did
          it (built: his robot as built now, before: as it was)
   Which wish today (wishOfDay): a seeded pick from the day and the
   save – no Math.random – among the wishes he can do (the parts he has,
   the props in his hall), leaving out the
   ones done lately and yesterday's. The day is the device's own
   calendar day (like the gifts).
   Námsferill notes a wish done as a fact – among what he tried that
   day ("keyrði upp brekkuna (ósk Hannesar)") – never as something he
   learned.
   Plain data and plain functions (no page, no clock of their own), so
   they are unit-tested in Node.
   --------------------------------------------------------------- */
import { createRng } from '../core/rng.js';
import { wheelsOf } from '../sim/feats.js';

export const RECENT = 8;
export const TRIED = 'wish-';            // a wish done goes into Námsferill as an experiment of the day: 'wish-' + its id                 // the wishes done last that aren't offered again yet (and that the save keeps)

/** Every part's coat, in order, as one text (to tell whether a change painted something). @param {Built} built */
const coats = built => built.parts.map(p => p.paint.main).join();
/** True when every part of a robot of 3 parts or more wears the same coat. @param {Built} built */
const oneCoat = built => built.parts.length >= 3 && new Set(built.parts.map(p => p.paint.main)).size === 1;

const CLAWS = ['claw', 'gripper'];
const CRATES = ['tower', 'crate-corner', 'crate-back'];   // the hall's crate props (any one of them will do)

/** @type {{ id: string, band: number, needs?: (string | string[])[], toys?: (string | string[])[], hall?: (f: Feats) => boolean, shop?: (built: Built, before: Built) => boolean }[]} */
export const WISHES = [
  // easy: the hall's toys and places, with the robot he has
  { id: 'hill', band: 1, hall: f => f.onHill },
  { id: 'pins', band: 1, toys: ['pins'], hall: f => f.pinsDown >= 5 },
  { id: 'goal', band: 1, toys: ['ball'], hall: f => f.count('goal') > 0 },
  { id: 'geysir', band: 1, hall: f => f.count('geysir') > 0 },
  { id: 'dominoes', band: 1, toys: ['dominoes'], hall: f => f.dominoesDown >= f.dominoes - 2 },
  { id: 'far', band: 1, hall: f => f.squares >= 20 },
  { id: 'moon', band: 1, hall: f => f.planet === 'moon' && f.planetSquares >= 10 },
  { id: 'dance', band: 1, hall: f => f.count('dance') > 0 },
  { id: 'spin', band: 1, hall: f => f.turns >= 1 },
  // big air off the jump ramp: a real flight (src/sim/bigair.js) – on the Moon or Mars; on Earth the starter only drops past
  // the lip (the first 'jump' wish was dropped when Earth gave none – its id is never used again)
  { id: 'rampJump', band: 1, toys: ['jump'], hall: f => f.count('air') > 0 },
  { id: 'paint', band: 1, shop: (built, before) => oneCoat(built) && coats(built) !== coats(before) },
  { id: 'horn', band: 1, needs: ['horn'], hall: f => f.count('honk') > 0 },
  { id: 'boost', band: 1, needs: ['booster'], hall: f => f.boosted >= 0.5 },
  { id: 'bubbles', band: 1, needs: ['bubbles'], hall: f => f.blew >= 3 },
  // a bit harder
  { id: 'strike', band: 2, toys: ['pins'], hall: f => f.strike },          // with a ball: the robot driven through them is no strike (owner, D-126)
  { id: 'crate', band: 2, toys: [CRATES], hall: f => f.crateOnPad },
  { id: 'moonJump', band: 2, hall: f => f.count('air', 'moon') + f.count('geysir', 'moon') > 0 },
  { id: 'marsHill', band: 2, hall: f => f.planet === 'mars' && f.onHill },
  { id: 'lift', band: 2, needs: [CLAWS], toys: ['pins'], hall: f => f.lifted },
  { id: 'wheels', band: 2, shop: (built, before) => wheelsOf(built) >= 6 && wheelsOf(before) < 6 },
  { id: 'solar', band: 2, needs: ['power-solar'], hall: f => f.sources.length > 0 && f.sources.every(id => id === 'power-solar') && f.squares >= 3 },
  // harder still
  { id: 'carry', band: 3, needs: [CLAWS], toys: ['pins'], hall: f => f.carried >= 3 },
];

/** The wish with this id, or undefined. @param {string} id */
export const wishById = id => WISHES.find(w => w.id === id);

/** The key of a wish's line in T.hannesSays ('hill' → 'wishHill'). @param {string} id */
export const lineOf = id => 'wish' + id.charAt(0).toUpperCase() + id.slice(1);

/** The hardest band of wishes offered after `n` wishes done: the first ones are easy. @param {number} n */
export const bandFor = n => (n < 3 ? 1 : n < 8 ? 2 : 3);

/** The wish record as a new save has it: no day yet. @returns {WishDay} */
export const freshWishes = () => ({ day: '', id: '', done: false, told: false, past: [], n: 0 });

/**
 * A wish record from whatever a save holds (anything): a damaged or strange value falls back to its default. An id
 * this version doesn't know is kept (a save from a newer game); it is simply never checked.
 * @param {any} d
 * @returns {WishDay}
 */
export function cleanWishes(d) {
  const w = freshWishes();
  if (d === null || typeof d !== 'object' || Array.isArray(d)) return w;
  const ID = /^[A-Za-z0-9-]{1,24}$/;
  if (typeof d.day === 'string' && /^\d{4}-\d\d-\d\d$/.test(d.day)) w.day = d.day;
  if (typeof d.id === 'string' && ID.test(d.id)) w.id = d.id;
  w.done = d.done === true;
  w.told = d.told === true;
  if (Array.isArray(d.past)) w.past = d.past.filter(id => typeof id === 'string' && ID.test(id)).slice(-RECENT);
  if (Number.isFinite(d.n) && d.n > 0) w.n = Math.min(99999, Math.floor(d.n));
  return w;
}

/**
 * Which props stand in his hall, as the test saying so (for canDo): props = his list in the save (Brautasmiðja,
 * src/sim/arrange.js), null = the hall as built, where every prop stands.
 * @param {{ id: string }[] | null} props
 * @returns {(id: string) => boolean}
 */
export const inHall = props => id => !props || props.some(p => p.id === id);

/**
 * True when he can do wish w: he has every part it needs (has(id): the part is his – see the top of this file) and every
 * prop it needs stands in his hall (there(id), see inHall; the hall as built when left out).
 * @param {typeof WISHES[number]} w
 * @param {(id: string) => boolean} has
 * @param {(id: string) => boolean} [there]
 */
export const canDo = (w, has, there = inHall(null)) =>
  (w.needs ?? []).every(need => [need].flat().some(has)) && (w.toys ?? []).every(need => [need].flat().some(there));

/**
 * Today's wish record: the one kept when it is today's, else a new one for `day` – a seeded pick (the day and the save
 * are the seed: the same save on the same day always gets the same wish) among the wishes he can do (has: see canDo)
 * in the bands open to him (there: the props in his hall, see canDo), leaving out the ones done lately and yesterday's (when nothing is left, they come back).
 * There is always one: some easy wishes need nothing but the hall's fixed places and the robot he has. A wish kept for
 * today stays, even when he then takes its prop away: it can be done again when he puts the prop back.
 * @param {WishDay} record
 * @param {string} day  'YYYY-MM-DD'
 * @param {(id: string) => boolean} has
 * @param {(id: string) => boolean} [there]
 * @returns {WishDay}
 */
export function wishOfDay(record, day, has, there = inHall(null)) {
  if (record.day === day) return record;
  const open = WISHES.filter(w => w.band <= bandFor(record.n) && canDo(w, has, there));
  const fresh = open.filter(w => !record.past.includes(w.id) && w.id !== record.id);
  const from = fresh.length ? fresh : open;
  return { ...record, day, id: createRng(`${day}|${record.n}|${record.past.join()}`).pick(from).id, done: false, told: false };
}

/** The record once today's wish is done: done, counted, and among the ones done lately. @param {WishDay} record @returns {WishDay} */
export const wishDone = record => ({ ...record, done: true, past: [...record.past, record.id].slice(-RECENT), n: record.n + 1 });
