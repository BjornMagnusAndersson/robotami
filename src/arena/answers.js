// @ts-check
/* ---------------------------------------------------------------
   The bots answer his build (FIGHTS.md §3.8 and §5, "against one build
   wins everything", D-170): a robot that wins every bout the same way
   never has a reason to try something else. So an opponent that has
   lost to one of his tricks comes to the next bout ready for it – with
   a part on its own robot that he can see (a Lóð, a Brynja, four
   wheels), the way he could have built one himself:
     1 his build is read for its strongest trick (trickOf): armour (a
       Brynja), weight (a Lóð), four wheels, a flipper, a spinner, a
       booster, a claw (his starter's own), or nothing special;
     2 when he beats an opponent, it remembers that trick (the save's
       fights.adapt.seen) – a win, never a loss: a robot that beat
       nothing is not answered, and nothing is taken from him;
     3 the next bout against that opponent, it brings the part ANSWERS
       says for that trick (answerFor). The first bout against an
       opponent is always its plain self, and a trick with no answer
       (a weak build, no trick at all) meets the plain opponent;
     4 so no one build wins every time – and every answer has its own
       answer, which Hannes points at (as a picture, never in words)
       after three lost bouts in a row (wantsHint).
   The answers were measured, not guessed: private/fight-tools/adapt/.
   Pure: no clock, no random numbers – the same robot and the same
   save give the same opponent, so any bout can be played again.
   Words (and the parts' icons) in src/text/is.js, T.fight.brought.
   --------------------------------------------------------------- */
import { PARTS } from '../parts/registry.js';

/**
 * What an opponent can have built on to answer him: name → { icon (src/ui/icons.js) and one of: parts (what is added on the
 * robot's first part: { part, on: its socket }), chassis (the id of a body with more wheels, in its first part's place) or
 * source (the id of a stronger battery, in its battery box's place) }. (No opponent brings 'wheels' yet: the fight lab
 * builds his counters with it.)
 */
export const ADDS = {
  brynja: { icon: 'armour', parts: [{ part: 'armour-wedge', on: 'front' }] },
  lod: { icon: 'weight', parts: [{ part: 'ballast', on: 'left' }, { part: 'ballast', on: 'right' }] },
  wheels: { icon: 'wheel', chassis: 'chassis-car4' },
  pack: { icon: 'bolt', source: 'power-pack' },
};

/**
 * What each opponent brings against each of his tricks: opponent id → trick → { adds (names of ADDS, in this order),
 * hint (the icon of a part that does well against it: what Hannes points at after three lost bouts) }. A trick that is
 * not here is not answered. Measured: private/fight-tools/adapt/.
 * @type {Record<string, Record<string, { adds: string[], hint: string }>>}
 */
export const ANSWERS = {
  // Kubbur (a plain three-wheeler that pushes) is beaten by every trick, so it answers most: a wedge against armour, wheels
  // and both; weight against weight and against the claw
  kubbur: {
    armour: { adds: ['brynja'], hint: 'weight' },
    both: { adds: ['brynja'], hint: 'weight' },
    wheels: { adds: ['brynja'], hint: 'weight' },
    weight: { adds: ['lod'], hint: 'armour' },
    claw: { adds: ['lod'], hint: 'armour' },
    // a flipper (the owner's four-wheeler with a flipper, an arm and a Lóð won 19 of 20): a wedge it can't get under and a
    // stronger battery – he still wins 8 of 16 (a Brynja and a Lóð: 13 of 16; a Brynja on four wheels: 0 of 16)
    flipper: { adds: ['brynja', 'pack'], hint: 'weight' },
  },
  // Krabbi's claw already counters weight and four wheels: it only answers armour (and it takes a stronger battery to beat that)
  krabbi: {
    armour: { adds: ['lod'], hint: 'bolt' },
    flipper: { adds: ['lod'], hint: 'bolt' },                // (his flipper build: 20–0 → 8–8; the hint as for armour: the same Krabbi)
  },
  // Flippi keeps its flipper in front, where a Brynja would go: it answers with weight or a stronger battery
  flippi: {
    armour: { adds: ['pack'], hint: 'weight' },
    weight: { adds: ['lod'], hint: 'wheel' },
    wheels: { adds: ['pack'], hint: 'weight' },
    flipper: { adds: ['lod'], hint: 'wheel' },               // (flipper against flipper: his 19–1 → 13–19; the hint as for weight: the same Flippi)
  },
};

/**
 * The robot (saved data) with the named ADDS built on its first part, the new parts numbered after its last (and, when
 * `paint` is given, painted like that). A part that doesn't fit its socket is left out when the robot is built.
 * @param {SavedRobot} data
 * @param {string[]} names
 * @param {Paint} [paint]
 * @returns {SavedRobot}
 */
export function withAdds(data, names, paint) {
  return names.reduce((robot, name) => {
    const add = ADDS[name], root = robot.parts.find(p => !p.on);
    if (!add || !root) throw new Error(`no counter called ${name}`);
    if ('chassis' in add) return { ...robot, parts: robot.parts.map(p => (p === root ? { ...p, part: add.chassis } : p)) };
    if ('source' in add) return { ...robot, parts: robot.parts.map(p => (PARTS.get(p.part)?.power === 'source' ? { ...p, part: add.source } : p)) };
    let n = Math.max(...robot.parts.map(p => p.n));
    const parts = [...robot.parts, ...add.parts.map(a => /** @type {SavedPart} */ ({ n: ++n, part: a.part, on: [root.n, a.on], turn: 0, ...(paint && { paint }) }))];
    return { ...robot, parts, lastN: n };
  }, data);
}

/** How many of a robot's parts are of id `id`. */
const count = (data, id) => data.parts.filter(p => p.part === id).length;

/**
 * His robot's strongest trick, from its parts: 'both' (a Brynja and a Lóð), 'armour' (a Brynja), 'weight' (a Lóð), 'wheels'
 * (four or more driven wheels; a flipper comes before weight and wheels), 'flipper', 'spinner', 'booster', 'claw' (a claw or gripper: his starter robot's own trick) or
 * 'plain'.
 * @param {SavedRobot} data
 */
export function trickOf(data) {
  const wheels = data.parts.reduce((sum, p) => sum + Object.values(PARTS.get(p.part)?.links ?? {}).filter(l => l.joint === 'motor').length, 0);
  if (count(data, 'armour-wedge') && count(data, 'ballast')) return 'both';
  if (count(data, 'armour-wedge')) return 'armour';
  if (count(data, 'flipper')) return 'flipper';             // (a flipper is the trick to answer, whatever it stands on: 8 Dec)
  if (count(data, 'ballast')) return 'weight';
  if (wheels >= 4) return 'wheels';
  for (const id of ['spinner', 'booster']) if (count(data, id)) return id;
  return count(data, 'claw') || count(data, 'gripper') ? 'claw' : 'plain';
}

/**
 * What opponent `foe` brings to the next bout: { adds (names of ADDS, [] for its plain self), hint } – what it saw him
 * win with (fights.adapt.seen) and what ANSWERS says to that.
 * @param {Adapt} adapt the save's fights.adapt
 * @param {string} foe
 */
export function answerFor(adapt, foe) {
  return ANSWERS[foe]?.[adapt.seen[foe]] ?? { adds: [], hint: '' };
}

/**
 * A short mark of a robot's parts (not their paint or places): when it changes, he has built something else.
 * @param {SavedRobot} data
 */
export const signOf = data => data.parts.map(p => p.part).sort().join(',');

/**
 * A bout against `foe` is over: when he won, the opponent remembers the trick (a win never takes anything away); when he
 * lost against an opponent that brought something, the losses in a row with this robot are counted (anything else ends
 * the row). `answered` = it brought something to this bout.
 * @param {Adapt} adapt the save's fights.adapt (changed)
 * @param {string} foe
 * @param {SavedRobot} data his robot
 * @param {boolean} won
 * @param {boolean} answered
 */
export function boutOver(adapt, foe, data, won, answered) {
  const sig = signOf(data), same = adapt.row.foe === foe && adapt.row.sig === sig;
  if (won) adapt.seen[foe] = trickOf(data);
  adapt.row = !won && answered ? { foe, sig, lost: same ? adapt.row.lost + 1 : 1 } : { foe: '', sig: '', lost: 0 };
}

/** He lost this many bouts in a row against an opponent that brought something, with the same robot: Hannes points at a counter. */
export const HINT_AFTER = 3;

/**
 * Whether Hannes points at a counter after this bout: it was lost against an opponent that brought something, and so
 * were the HINT_AFTER − 1 before it (boutOver has counted this one).
 * @param {Adapt} adapt
 * @param {string} foe
 * @param {SavedRobot} data
 */
export const wantsHint = (adapt, foe, data) => adapt.row.foe === foe && adapt.row.sig === signOf(data) && adapt.row.lost >= HINT_AFTER;

/** A fresh answer record for the save: nothing seen yet, no lost bouts in a row. @returns {Adapt} */
export const freshAdapt = () => ({ seen: {}, row: { foe: '', sig: '', lost: 0 } });

/**
 * The answer record as read from a save, made safe (an older save has none: nothing seen yet). Ids that don't look like
 * ids are left out; one this version doesn't know is kept (a newer game's opponent or trick).
 * @param {unknown} d
 * @returns {Adapt}
 */
export function cleanAdapt(d) {
  const adapt = freshAdapt(), id = /^[a-z0-9-]{1,20}$/, o = /** @type {any} */ (d);
  if (o?.seen && typeof o.seen === 'object' && !Array.isArray(o.seen)) {
    for (const [foe, trick] of Object.entries(o.seen).slice(0, 40)) if (id.test(foe) && typeof trick === 'string' && id.test(trick)) adapt.seen[foe] = trick;
  }
  const row = o?.row;
  if (typeof row?.foe === 'string' && typeof row.sig === 'string' && row.sig.length <= 400 && Number.isFinite(row.lost)) {
    adapt.row = { foe: id.test(row.foe) ? row.foe : '', sig: row.sig, lost: Math.max(0, Math.min(99, Math.round(row.lost))) };
  }
  return adapt;
}
