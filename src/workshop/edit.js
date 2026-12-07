// @ts-check
/* ---------------------------------------------------------------
   Changing a robot's saved data in the workshop: add a part on a
   socket, take one off (with everything on it), turn it, mirror it
   to the other side, lay or pull a power wire – and undo.
   A new part plugs itself in (plugIn, KID-REVIEW #1): a part that
   uses power gets an ordinary wire from the battery that suits it
   best, and a new battery takes every part that has no power yet –
   so a change works in the hall at once. The screens lay that wire in
   the same change as the part (one undo takes both), and only where
   the lesson gate allows it.
   A whole side of wheels is one brain port and one plug (the Y-cable,
   src/parts/drive.js): a wire laid or pulled on one wheel of a side is
   laid or pulled on all of them, and a wheel put on a side that is
   plugged in gets its side's wires. The port limit counts ports, not
   parts: a wheel that joins a side and a light never cost one.
   A part dropped on one of its own kind takes its place (swapPart,
   KID-REVIEW #4: a Kraftservó on his Servó, a Tröllahjól on a Hjól,
   a battery on a battery): what sits on the old part stays on, its
   wires stay, and a gift's part is fitted that way for him (fitGift).
   Plain data in, plain data out (the format is in src/parts/robot.js);
   nothing here draws, so it is all unit-tested. Every change returns
   a NEW robot and leaves the one passed in untouched, so undo only
   has to remember the robots it saw.
   Like painting (repaint.js), changes work on the robot as saved:
   parts this game version doesn't know stay in the data (they fall
   off only when the robot is built).
   --------------------------------------------------------------- */
import { PARTS, isWheel } from '../parts/registry.js';
import { MAX_PARTS } from '../parts/robot.js';
import { canGearPart } from '../parts/gear.js';
import { needsPower, poweredParts } from '../sim/power.js';
import { driveSides, fillSides, isDriveWheel, matesOf, portsOf, takesPort } from '../parts/drive.js';

export const BRAIN_PORTS = 8;        // the ports a robot with no brain may use (a brain says its own: `ports`; DESIGN.md "Limits")
const UNDO_STEPS = 40;               // how many changes undo remembers

/** True for a plain object. */
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);

/** The socket on the other side: 'left' ↔ 'right' ('top-front-left' → 'top-front-right'); others stay the same. */
export const otherSide = id => String(id).replace(/left|right/, side => (side === 'left' ? 'right' : 'left'));

/** The saved parts that look like parts (a damaged save can hold anything). */
const partsOf = robot => (Array.isArray(robot?.parts) ? robot.parts.filter(p => isObj(p) && Number.isInteger(p.n)) : []);

/**
 * The number the next new part gets: one more than any number this robot has ever used. `lastN` remembers the
 * highest one, so a number is never given twice even after parts are taken off (wires and, later, programs point
 * at parts by number).
 * @param {SavedRobot} robot
 * @returns {number}
 */
export function nextN(robot) {
  return Math.max(Number.isInteger(robot.lastN) ? robot.lastN : 0, ...partsOf(robot).map(p => p.n), 0) + 1;
}

/**
 * Part n and every part sitting on it (on it, on those, …), as a set of numbers.
 * @param {SavedRobot} robot
 * @param {number} n
 * @returns {Set<number>}
 */
export function branchOf(robot, n) {
  const parts = partsOf(robot), out = new Set([n]);
  for (let grew = true; grew;) {
    grew = false;
    for (const p of parts) if (Array.isArray(p.on) && out.has(p.on[0]) && !out.has(p.n)) { out.add(p.n); grew = true; }
  }
  return out;
}

/**
 * The free sockets of a robot: [{ n, socket }] for every socket of a known part that nothing sits on yet.
 * @param {SavedRobot} robot
 * @returns {{ n: number, socket: string }[]}
 */
export function freeSockets(robot) {
  const parts = partsOf(robot), taken = new Set(parts.filter(p => Array.isArray(p.on)).map(p => `${p.on[0]}:${p.on[1]}`));
  return parts.flatMap(p => (PARTS.get(p.part)?.sockets ?? []).filter(s => !taken.has(`${p.n}:${s.id}`)).map(s => ({ n: p.n, socket: s.id })));
}

/**
 * How many brain ports a robot has: its brain's `ports` (no brain: BRAIN_PORTS).
 * @param {SavedRobot} robot
 */
export function portLimit(robot) {
  return partsOf(robot).map(p => PARTS.get(p.part)).find(def => def?.family === 'brain')?.ports ?? BRAIN_PORTS;
}

/**
 * Why these parts (ids), picked from the tray before he has chosen where they go, can't be added to the robot now, or
 * null when they can: 'full' (more than MAX_PARTS parts), 'ports' (more ports than its brain has – a drive wheel takes
 * none while the robot has a side of wheels it could join, a light never takes one) or 'brain' (a second brain). Where
 * a part lands is checked exactly when it is dropped (refusal).
 * @param {SavedRobot} robot
 * @param {string[]} partIds
 * @returns {'full' | 'ports' | 'brain' | null}
 */
export function whyNot(robot, partIds) {
  const adding = partIds.map(id => PARTS.get(id));
  const all = [...partsOf(robot).map(p => PARTS.get(p.part)).filter(Boolean), ...adding];
  if (all.length > MAX_PARTS) return 'full';
  const joins = driveSides(robot).length > 0, more = adding.filter(def => takesPort(def) && !(joins && isDriveWheel(def))).length;
  if (more && portsOf(robot) + more > portLimit(robot)) return 'ports';
  if (adding.some(d => d.family === 'brain') && all.filter(d => d.family === 'brain').length > 1) return 'brain';
  return null;
}

/**
 * Why `after` – the robot `before` with parts added (a drop, a mirror) – can't be, or null when it can: 'full' (more
 * than MAX_PARTS parts), 'brain' (a second brain) or 'ports' (more ports in use than its brain has, portsOf). Only what
 * the change makes worse is refused: more parts, a brain more, a port more or a brain with fewer ports – so a
 * friend's over-full robot from a code can still be trimmed and painted, and a wheel that joins a side always goes on.
 * @param {SavedRobot} before
 * @param {SavedRobot} after
 * @returns {'full' | 'ports' | 'brain' | null}
 */
export function refusal(before, after) {
  /** The parts of a robot this game knows. @param {SavedRobot} robot */
  const known = robot => partsOf(robot).map(p => PARTS.get(p.part)).filter(Boolean);
  /** How many brains among them. @param {PartDef[]} defs */
  const brains = defs => defs.filter(def => def.family === 'brain').length;
  const was = known(before), is = known(after);
  if (is.length > MAX_PARTS && is.length > was.length) return 'full';
  if (brains(is) > 1 && brains(is) > brains(was)) return 'brain';
  const ports = portsOf(after), limit = portLimit(after);
  if (ports > limit && (ports > portsOf(before) || limit < portLimit(before))) return 'ports';
  return null;
}

/**
 * Add a part on a free socket. add = { part: id, on: [parent n, socket id], turn?: 0–3, paint? } (no paint = the
 * part's own colours). Returns { robot, n } – the new robot and the new part's number – or { robot, n: null,
 * why } when it can't go there ('socket': taken or unknown, or a reason from refusal()).
 * @param {SavedRobot} robot
 * @param {{ part: string, on: [number, string], turn?: number, paint?: Paint }} add
 * @returns {{ robot: SavedRobot, n: number | null, why?: string }}
 */
export function addPart(robot, { part, on, turn = 0, paint }) {
  const def = PARTS.get(part);
  if (!def || !freeSockets(robot).some(f => f.n === on[0] && f.socket === on[1])) return { robot, n: null, why: 'socket' };
  const n = nextN(robot);
  /** @type {SavedPart} */
  const added = { n, part, on: [on[0], on[1]], turn: [0, 1, 2, 3].includes(turn) ? turn : 0, paint: structuredClone(paint ?? def.paint) };
  const next = { ...robot, lastN: n, parts: [...robot.parts, added] }, why = refusal(robot, next);
  return why ? { robot, n: null, why } : { robot: next, n };
}

/**
 * Take part n off with everything on it, and the wires to and from those parts. The first part (the robot's base)
 * can't be taken off: the same robot comes back. Returns { robot, gone: [numbers taken off] }.
 * @param {SavedRobot} robot
 * @param {number} n
 * @returns {{ robot: SavedRobot, gone: number[] }}
 */
export function removePart(robot, n) {
  const part = partsOf(robot).find(p => p.n === n);
  if (!part || !Array.isArray(part.on)) return { robot, gone: [] };
  const gone = branchOf(robot, n);
  return {
    robot: {
      ...robot, lastN: nextN(robot) - 1,
      parts: robot.parts.filter(p => !(isObj(p) && gone.has(p.n))),
      wires: (robot.wires ?? []).filter(w => !gone.has(w?.from) && !gone.has(w?.to)),
    },
    gone: [...gone],
  };
}

/**
 * Turn part n a quarter turn further round its socket (0 → 1 → 2 → 3 → 0). The base doesn't turn.
 * @param {SavedRobot} robot
 * @param {number} n
 * @returns {SavedRobot}
 */
export function turnPart(robot, n) {
  return { ...robot, parts: robot.parts.map(p => (isObj(p) && p.n === n && Array.isArray(p.on) ? { ...p, turn: ((p.turn ?? 0) + 1) % 4 } : p)) };
}

/** The gear a tap on the gear button gives next: none → Hratt → Sterkt → none. @param {string | undefined} gear @returns {'fast' | 'strong' | undefined} */
export const nextGear = gear => (gear === 'fast' ? 'strong' : gear === 'strong' ? undefined : 'fast');

/**
 * The parts a gear change on part n reaches: n and every other wheel of the same kind on the robot (all his Hjól, or all
 * his Stórhjól) – so a car's wheels always turn alike and it drives straight. Empty when part n can't have a gear (no
 * wheel motor).
 * @param {SavedRobot} robot
 * @param {number} n
 * @returns {number[]}
 */
export function gearing(robot, n) {
  const parts = partsOf(robot), part = parts.find(p => p.n === n), def = PARTS.get(part?.part);
  return def && canGearPart(def) ? parts.filter(p => p.part === part.part).map(p => p.n) : [];
}

/**
 * Give the wheels of part n's kind its next gear (nextGear: none → Hratt → Sterkt → none; Hratt turns faster and pushes
 * less, Sterkt the other way round, src/parts/gear.js). Returns { robot, ns: the parts changed } – the same robot and no
 * numbers when part n has no wheel motor to gear.
 * @param {SavedRobot} robot
 * @param {number} n
 * @returns {{ robot: SavedRobot, ns: number[] }}
 */
export function gearPart(robot, n) {
  const ns = gearing(robot, n), gear = nextGear(partsOf(robot).find(p => p.n === n)?.gear);
  if (!ns.length) return { robot, ns };
  return { robot: { ...robot, parts: robot.parts.map(p => (isObj(p) && ns.includes(p.n) ? withGear(p, gear) : p)) }, ns };
}

/** Part `p` with gear `gear` (undefined: the wheel as it always was – the key is left off, so a robot without gears saves as it did). @param {SavedPart} p @param {string | undefined} gear */
function withGear(p, gear) {
  const out = { ...p };
  if (gear) out.gear = gear; else delete out.gear;
  return out;
}

/**
 * Where a mirror copy of part n would go: [parent n, socket id] on the robot's other side – the mirrored socket of
 * the same parent ('left' → 'right'), or, when the parent is a middle part with no left or right, nowhere.
 * Null when there is no other side or something already sits there.
 * @param {SavedRobot} robot
 * @param {number} n
 * @returns {[number, string] | null}
 */
export function mirrorSpot(robot, n) {
  const part = partsOf(robot).find(p => p.n === n);
  if (!part || !Array.isArray(part.on)) return null;
  const across = otherSide(part.on[1]);
  if (across === part.on[1]) return null;
  const free = freeSockets(robot).some(f => f.n === part.on[0] && f.socket === across);
  return free ? [part.on[0], across] : null;
}

/**
 * Copy part n and everything on it to the robot's other side, as a mirror image: the copy sits on the mirrored
 * socket, its parts on the mirrored sockets of the copies, turned the other way round; wires from a power source
 * outside the branch go to the copies too (so a mirrored arm works at once). Returns { robot, ns: [new numbers] }
 * or { robot, ns: [], why } ('side': no free other side, or a reason from refusal()).
 * @param {SavedRobot} robot
 * @param {number} n
 * @returns {{ robot: SavedRobot, ns: number[], why?: string }}
 */
export function mirrorPart(robot, n) {
  const spot = mirrorSpot(robot, n);
  if (!spot) return { robot, ns: [], why: 'side' };
  const branch = branchOf(robot, n), parts = partsOf(robot).filter(p => branch.has(p.n) && PARTS.get(p.part));
  const copyOf = new Map();
  let next = nextN(robot);
  for (const p of parts) copyOf.set(p.n, next++);
  const copies = parts.map(p => ({
    ...structuredClone(p), n: copyOf.get(p.n), turn: (4 - (p.turn ?? 0)) % 4,
    on: p.n === n ? spot : [copyOf.get(p.on[0]), otherSide(p.on[1])],
  }));
  const wires = (robot.wires ?? []).filter(w => copyOf.has(w?.to)).map(w => ({ from: copyOf.get(w.from) ?? w.from, to: copyOf.get(w.to) }));
  const mirrored = { ...robot, lastN: next - 1, parts: [...robot.parts, ...copies], wires: [...(robot.wires ?? []), ...wires] };
  const why = refusal(robot, mirrored);
  return why ? { robot, ns: [], why } : { robot: mirrored, ns: copies.map(c => c.n) };
}

/**
 * Plug source part `from` into part `to`: a power wire from it – into every wheel of `to`'s side when `to` is a wheel
 * of one (one plug, saved as a wire per wheel: src/parts/drive.js). Returns the new robot, or the same one when every
 * wire is already there or it doesn't make sense (not a source, or a part that uses no power).
 * @param {SavedRobot} robot
 * @param {number} from
 * @param {number} to
 * @returns {SavedRobot}
 */
export function addWire(robot, from, to) {
  const parts = partsOf(robot), a = PARTS.get(parts.find(p => p.n === from)?.part), b = PARTS.get(parts.find(p => p.n === to)?.part);
  const wires = robot.wires ?? [];
  if (a?.power !== 'source' || !b || !needsPower(b)) return robot;
  const more = matesOf(robot, to).filter(n => !wires.some(w => w?.from === from && w?.to === n)).map(n => ({ from, to: n }));
  return more.length ? { ...robot, wires: [...wires, ...more] } : robot;
}

/**
 * Pull out the plug from part `from` into part `to`: its wire – and, for a wheel of a side, the wires into every wheel
 * of that side (the same robot comes back if there is none).
 * @param {SavedRobot} robot
 * @param {number} from
 * @param {number} to
 * @returns {SavedRobot}
 */
export function removeWire(robot, from, to) {
  const wires = robot.wires ?? [], side = matesOf(robot, to);
  /** True for a wire of this plug. */
  const ours = w => w?.from === from && side.includes(w?.to);
  return wires.some(ours) ? { ...robot, wires: wires.filter(w => !ours(w)) } : robot;
}

/**
 * How well a source of strength `source` (⚡) suits a part of strength `part`, as a rank – lower is better: the same
 * strength 0, one step stronger 1 (it works fully too), one weaker 2 (it works weakly), two stronger 3 (turbo, then
 * hot) and so on (src/sim/power.js says what each does).
 */
const strengthRank = (source, part) => (source > part ? 2 * (source - part) - 1 : 2 * (part - source));

/**
 * What the parts wired to power source s ask of it when they all work at once (in bolts), leaving out parts `skip`.
 * @param {SavedRobot} robot
 * @param {number} s
 * @param {number[]} [skip]
 */
function loadOf(robot, s, skip = []) {
  const parts = partsOf(robot);
  return (robot.wires ?? []).filter(w => w?.from === s && !skip.includes(w.to))
    .reduce((sum, w) => sum + (PARTS.get(parts.find(p => p.n === w.to)?.part)?.draw ?? 0), 0);
}

/**
 * The power source part n (a part that uses power) would plug itself into: of the sources `may(from)` allows, the one
 * whose ⚡ suits it best (strengthRank), then one with room for it (what its parts draw at once, with this one too,
 * within its Afl), then the first on the robot. Null when there is none.
 * @param {SavedRobot} robot
 * @param {number} n
 * @param {(from: number) => boolean} may
 * @returns {number | null}
 */
function sourceFor(robot, n, may) {
  const parts = partsOf(robot), def = PARTS.get(parts.find(p => p.n === n)?.part);
  const ranked = parts.filter(p => PARTS.get(p.part)?.power === 'source' && may(p.n)).map(p => {
    const source = PARTS.get(p.part);
    return { n: p.n, fit: strengthRank(source.level, def.level), full: loadOf(robot, p.n) + def.draw > source.capacity ? 1 : 0 };
  });
  ranked.sort((a, b) => a.fit - b.fit || a.full - b.full);
  return ranked[0]?.n ?? null;
}

/**
 * The robot with new parts `ns` plugged in, the way a new part plugs itself in (the top of this file): a part that
 * uses power and has no power yet gets a wire from the source that suits it best (sourceFor) – a wheel put on a side
 * that is plugged in has power already and gets its side's wires (fillSides), one on a side of its own a new plug; a
 * new power source gets a wire to every part (every side) that has no power yet. Only wires `may(from, to)` allows are
 * laid (the lesson gate; anything in free play). Ordinary wires (addWire): seen, moved and pulled out like any he
 * lays himself. The brain's port limit holds by itself: a part past it never got on (refusal). Returns the same robot
 * when there is nothing to plug in.
 * @param {SavedRobot} robot
 * @param {number[]} ns
 * @param {(from: number, to: number) => boolean} [may]
 * @returns {SavedRobot}
 */
export function plugIn(robot, ns, may = () => true) {
  let out = robot;
  for (const n of ns) {
    const parts = partsOf(out), def = PARTS.get(parts.find(p => p.n === n)?.part);
    const fed = poweredParts({ parts, wires: (out.wires ?? []).filter(isObj) });
    /** True when the lesson gate lets source s be plugged into part m (into every wheel of its side). */
    const mayPlug = (s, m) => matesOf(out, m).every(k => may(s, k));
    if (def?.power === 'source') {
      for (const p of parts) {
        const user = PARTS.get(p.part);
        if (user && needsPower(user) && !fed.has(p.n) && mayPlug(n, p.n)) out = addWire(out, n, p.n);
      }
    } else if (def && needsPower(def) && !fed.has(n)) {
      const from = sourceFor(out, n, s => mayPlug(s, n));
      if (from !== null) out = addWire(out, from, n);
    }
  }
  return fillSides(out, may);
}

/**
 * What kind of thing a part is to a child, for swapping: 'brain', 'power' (a battery), 'servo' (what swings an arm),
 * 'wheel' or 'arm' (a short, long or bendy arm: the long one dropped on the short one takes its place, what it holds
 * staying on its end – Kraninn's lesson) – a part dropped on another of the same kind takes its place (swapPart). Null
 * for a part that is one of a kind (a base, a claw, a lamp, a caster …): it is only put on and taken off.
 * @param {PartDef | undefined} def
 * @returns {'brain' | 'power' | 'servo' | 'wheel' | 'arm' | null}
 */
export function kindOf(def) {
  if (!def) return null;
  if (def.family === 'brain') return 'brain';
  if (def.power === 'source') return 'power';
  if (def.family === 'tool' && def.tab === 'arm' && def.power === 'none') return 'arm';
  if (def.family !== 'mover') return null;
  if (def.power === 'servo') return 'servo';
  return Object.values(def.links).some(isWheel) ? 'wheel' : null;
}

/**
 * True when part `id` can take the place of part n: the same kind (kindOf) but another part, and every part sitting on
 * n sits on a socket the new part has too (so nothing has to come off).
 * @param {SavedRobot} robot
 * @param {number} n
 * @param {string} id
 */
export function canSwap(robot, n, id) {
  const parts = partsOf(robot), old = parts.find(p => p.n === n), def = PARTS.get(id), kind = kindOf(def);
  if (!old || !kind || old.part === id || kindOf(PARTS.get(old.part)) !== kind) return false;
  return parts.every(p => !(Array.isArray(p.on) && p.on[0] === n) || def.sockets.some(s => s.id === p.on[1]));
}

/** The mirror twin of part n: the same part on the other side of the same parent (a pair, as Spegla makes it), or null. */
function twinOf(robot, n) {
  const parts = partsOf(robot), part = parts.find(p => p.n === n);
  const across = Array.isArray(part?.on) ? otherSide(part.on[1]) : null;
  if (!across || across === part.on[1]) return null;
  return parts.find(p => Array.isArray(p.on) && p.on[0] === part.on[0] && p.on[1] === across && p.part === part.part)?.n ?? null;
}

/**
 * The parts that are swapped when part `id` is dropped on part n: n and its mirror twin, when the twin can take it
 * too (a pair of wheels stays a pair) – or none when n can't (canSwap).
 * @param {SavedRobot} robot
 * @param {number} n
 * @param {string} id
 * @returns {number[]}
 */
export function swapping(robot, n, id) {
  if (!canSwap(robot, n, id)) return [];
  const twin = twinOf(robot, n);
  return twin !== null && canSwap(robot, twin, id) ? [n, twin] : [n];
}

/**
 * Part m with its wire moved to a battery that suits it, when the one it has doesn't (it would run weak, or too
 * strong: strengthRank 2 or more) and the robot has a better one `may(from, m)` allows – for a wheel, its whole side's
 * plug moves (removeWire, addWire). The same robot when nothing moves.
 * @param {SavedRobot} robot
 * @param {number} m
 * @param {(from: number, to: number) => boolean} may
 * @returns {SavedRobot}
 */
function replug(robot, m, may) {
  const parts = partsOf(robot), def = PARTS.get(parts.find(p => p.n === m)?.part);
  /** How well part s suits part m as its source (strengthRank; a part that is no source never does). */
  const fit = s => {
    const source = PARTS.get(parts.find(p => p.n === s)?.part);
    return source?.power === 'source' ? strengthRank(source.level, def.level) : Infinity;
  };
  const wires = (robot.wires ?? []).filter(isObj), mine = wires.filter(w => w.to === m);
  if (!def || !needsPower(def) || !mine.length) return robot;
  const now = Math.min(...mine.map(w => fit(w.from)));
  if (now < 2) return robot;
  const bare = mine.reduce((out, w) => removeWire(out, w.from, m), robot);        // (a wheel's side loses that plug too)
  const from = sourceFor(bare, m, s => may(s, m));
  return from !== null && fit(from) < now ? addWire(bare, from, m) : robot;
}

/**
 * Swap part n for part `id` (KID-REVIEW #4): the new part takes its place – the same number, socket and turn, and its
 * paint (or `paint`) – so what sits on it stays on and its wires stay. A mirror pair swaps both (swapping). A wire that
 * leaves it running weak (or too strong) moves to a battery that suits it, if the robot has one (replug); a part with
 * no power plugs itself in (plugIn). A gear stays on a wheel swapped for another driven wheel and goes when the new
 * part has no wheel motor (a free wheel). `may(from, to)`: the wires the lesson gate allows (any in free play). Returns
 * { robot, ns: [the swapped numbers] }, or { robot, ns: [], why }: 'swap' (not one of its kind, or something on it has
 * no socket on the new part) or a reason from refusal() (more ports in use than the brain has – free wheels made
 * motor wheels, or later a brain with fewer ports).
 * @param {SavedRobot} robot
 * @param {number} n
 * @param {string} id
 * @param {{ paint?: Paint, may?: (from: number, to: number) => boolean }} [options]
 * @returns {{ robot: SavedRobot, ns: number[], why?: string }}
 */
export function swapPart(robot, n, id, { paint, may = () => true } = {}) {
  const ns = swapping(robot, n, id);
  if (!ns.length) return { robot, ns, why: 'swap' };
  const def = PARTS.get(id);
  /** @type {SavedRobot} */
  let out = {
    ...robot,
    parts: robot.parts.map(p => (isObj(p) && ns.includes(p.n) ? withGear({ ...p, part: id, paint: paint ? structuredClone(paint) : p.paint }, canGearPart(def) ? p.gear : undefined) : p)),
    wires: needsPower(def) || def.power === 'source' ? robot.wires : (robot.wires ?? []).filter(w => !ns.includes(w?.to)),
  };
  for (const m of ns) out = replug(out, m, may);
  out = plugIn(out, ns, may);
  const why = refusal(robot, out);
  return why ? { robot, ns: [], why } : { robot: out, ns };
}

// where a part a gift brings along goes (see bring): the fitted part's other shoulder, then the brain's ears (EARS: a
// counterweight high in the middle, its cable over the head clear of the face), then the first of the BRING sockets of
// the robot's base it has free – on top, behind the brain and away from the part fitted, then the front, the sides last
// (a heavy part on a side hangs low). These are for a fitted part on the left or in the middle; mirrored for one on the
// right.
const EARS = ['right', 'left'];
const BRING = ['top-back-right', 'top-back', 'back', 'top-back-left', 'top-front-right', 'top-front-left', 'top', 'front', 'right', 'left'];

/**
 * True when part n sits on the robot's right side: the first left or right on its way down to the base says so.
 * @param {SavedRobot} robot
 * @param {number} n
 */
function onRight(robot, n) {
  const parts = partsOf(robot);
  for (let p = parts.find(q => q.n === n), hops = 0; Array.isArray(p?.on) && hops < parts.length; p = parts.find(q => q.n === p.on[0]), hops++) {
    const side = /left|right/.exec(p.on[1]);
    if (side) return side[0] === 'right';
  }
  return false;
}

/**
 * A pair of gift wheels `id` for a robot with no wheel to swap – the ready cars, whose wheels are part of their body
 * (D-104: the 19 Dec Tröllahjól on the starter is a wow, never a project): one on the base's left socket, its mirror
 * image on the right, in `paint`, plugged in as any new wheel. Only when both sockets are free and the wheels reach the
 * floor from there (on the starter's car they lift its nose and drive along with its own wheels; the 4-wheeler's
 * sockets are up on its armour, so it gets the tray as before). Returns what fitGift returns, or null.
 * @param {SavedRobot} robot
 * @param {string} id
 * @param {Paint} [paint]
 * @returns {{ robot: SavedRobot, added: number[], removed: number[] } | null}
 */
function sidePair(robot, id, paint) {
  const base = partsOf(robot)[0], def = PARTS.get(id);
  const socket = PARTS.get(base?.part)?.sockets.find(s => s.id === 'left');
  if (!socket || socket.pos[1] > Object.values(def.links).find(isWheel).collider[0].r) return null;
  const put = addPart(robot, { part: id, on: [base.n, 'left'], paint });
  const pair = put.n === null ? null : mirrorPart(put.robot, put.n);
  if (!pair?.ns.length) return null;
  const ns = [put.n, ...pair.ns];
  return { robot: plugIn(pair.robot, ns), added: ns, removed: [] };
}

/**
 * The power source on the robot where parts ns (and the rest of their wheel sides) all work fully at once: strong
 * enough for each and not too strong (strengthRank under 2), with room for their draw on top of what it feeds besides
 * (within its Afl, so nothing sags) – the best ⚡ fit first, then the one that feeds them already. Null when none has.
 * @param {SavedRobot} robot
 * @param {number[]} ns
 * @returns {number | null}
 */
function roomFor(robot, ns) {
  const parts = partsOf(robot), fed = [...new Set(ns.flatMap(n => matesOf(robot, n)))];
  const defs = fed.map(n => PARTS.get(parts.find(p => p.n === n)?.part)), draw = defs.reduce((sum, d) => sum + (d?.draw ?? 0), 0);
  const wires = (robot.wires ?? []).filter(isObj);
  const fits = parts.filter(p => PARTS.get(p.part)?.power === 'source').map(p => {
    const source = PARTS.get(p.part);
    return { n: p.n, fit: Math.max(...defs.map(d => strengthRank(source.level, d.level))),
      room: loadOf(robot, p.n, fed) + draw <= source.capacity, here: ns.every(m => wires.some(w => w.from === p.n && w.to === m)) ? 0 : 1 };
  });
  return fits.filter(s => s.fit < 2 && s.room).sort((a, b) => a.fit - b.fit || a.here - b.here)[0]?.n ?? null;
}

/**
 * The robot with parts ns fed by power source s alone: their other plugs pulled out and s plugged in (for a wheel, its
 * whole side's plug: removeWire, addWire). The same robot when s feeds them alone already.
 * @param {SavedRobot} robot
 * @param {number} s
 * @param {number[]} ns
 * @returns {SavedRobot}
 */
function plugTo(robot, s, ns) {
  let out = robot;
  for (const m of ns) {
    for (const w of (out.wires ?? []).filter(w => w?.to === m && w.from !== s)) out = removeWire(out, w.from, m);
    out = addWire(out, s, m);
  }
  return out;
}

/**
 * The robot with part `id` that a gift brings along put on for fitted part n, on the first free spot of: n's other
 * shoulder, the brain's ears, the base (EARS, BRING; mirrored when n sits on the right). Returns addPart's
 * { robot, n }, or null when no spot is free (or it can't go on).
 * @param {SavedRobot} robot
 * @param {number} n
 * @param {string} id
 * @returns {{ robot: SavedRobot, n: number } | null}
 */
function bring(robot, n, id) {
  const parts = partsOf(robot), part = parts.find(p => p.n === n), right = onRight(robot, n);
  const brain = parts.find(p => PARTS.get(p.part)?.family === 'brain');
  /** Socket `s` of part m as a spot, mirrored when the fitted part sits on the right. */
  const at = (m, s) => `${m}:${right ? otherSide(s) : s}`;
  const spots = [
    ...(Array.isArray(part?.on) ? [`${part.on[0]}:${otherSide(part.on[1])}`] : []),
    ...(brain ? EARS.map(s => at(brain.n, s)) : []),
    ...BRING.map(s => at(parts[0].n, s)),
  ];
  const free = new Set(freeSockets(robot).map(f => `${f.n}:${f.socket}`)), spot = spots.find(s => free.has(s))?.split(':');
  const put = spot ? addPart(robot, { part: id, on: [Number(spot[0]), spot[1]] }) : null;
  return put?.n == null ? null : { robot: put.robot, n: put.n };
}

/**
 * His robot with a gift's part `id` fitted for him ("Prófa núna" on the gift's card, KID-REVIEW #4): it takes the place
 * of the first part of its kind the robot has (swapPart: with its mirror twin), wearing `paint` (as the crate showed it)
 * – or, for wheels with no wheel to swap, a pair goes on its sides (sidePair). Then the fitted parts plug into a battery
 * where they work fully, nothing sagging (roomFor) – so the gift works at full strength at once. When no battery on the
 * robot has that, the part the gift `brings` along comes too (the Hleðslupakki with the Kraftservó and with the
 * Tröllahjól; bring) and the fitted parts plug into it; with no part to bring, or no spot for it, they stay where they
 * plugged themselves in.
 * Returns { robot, added: [numbers put on], removed: [numbers taken off] } (a swapped part is both: it leaves, and its
 * new part arrives under the same number), or null when it can't be fitted (no part of its kind and no free sides).
 * @param {SavedRobot} robot
 * @param {string} id
 * @param {{ paint?: Paint, brings?: string }} [options]
 * @returns {{ robot: SavedRobot, added: number[], removed: number[] } | null}
 */
export function fitGift(robot, id, { paint, brings } = {}) {
  const old = partsOf(robot).find(p => canSwap(robot, p.n, id)), def = PARTS.get(id);
  const swapped = old ? swapPart(robot, old.n, id, { paint }) : null;
  const fitted = !old ? (kindOf(def) === 'wheel' ? sidePair(robot, id, paint) : null)
    : swapped.ns.length ? { robot: swapped.robot, added: swapped.ns, removed: swapped.ns } : null;
  if (!fitted || !needsPower(def)) return fitted;
  const ns = fitted.added, home = roomFor(fitted.robot, ns);
  if (home !== null) return { ...fitted, robot: plugTo(fitted.robot, home, ns) };
  const put = brings ? bring(fitted.robot, ns[0], brings) : null;
  if (!put) return fitted;
  return { robot: plugIn(plugTo(put.robot, put.n, ns), [put.n]), added: [...ns, put.n], removed: fitted.removed };
}

/**
 * Undo for the workshop: remember(robot) before each change keeps the robot as it was; undo() gives the last one
 * back (or null when there is nothing left). Only the last UNDO_STEPS changes are kept; it lasts while the game is
 * open (the save always holds the robot as it is now).
 */
export function createHistory() {
  /** @type {SavedRobot[]} */
  const past = [];
  return /** @satisfies {Sealed} */ ({
    /** Keep a robot as it was, before a change. @param {SavedRobot} robot */
    remember(robot) { past.push(robot); if (past.length > UNDO_STEPS) past.shift(); },
    /** The robot as it was before the last change, or null. */
    undo: () => past.pop() ?? null,
    /** True when there is something to undo. */
    get canUndo() { return past.length > 0; },
    /** Forget everything (another robot comes onto the pad). */
    clear() { past.length = 0; },
  });
}

/**
 * His robot with a part lent to it for a moment (the garden's mower, when his robot has none: a way past the wall,
 * D-077): the part on the first free socket that faces forward (the base's front first), turned as it comes, plugged
 * in as any new part plugs itself in (plugIn; no battery: no wire – it gets no power, as it would if he built it so).
 * Returns the new robot, or null when nothing faces forward free or the part can't go on (refusal). Nothing is saved:
 * the game drives the copy and his own robot stays as it was.
 * @param {SavedRobot} robot
 * @param {string} part
 * @returns {SavedRobot | null}
 */
export function lend(robot, part) {
  const parts = partsOf(robot);
  const forward = freeSockets(robot).filter(f => {
    const s = PARTS.get(parts.find(p => p.n === f.n).part).sockets.find(k => k.id === f.socket);
    return s.normal[2] === 1 && !s.link;
  });
  const spot = forward.find(f => f.n === parts[0]?.n) ?? forward[0];
  if (!spot) return null;
  const added = addPart(robot, { part, on: [spot.n, spot.socket] });
  return added.n === null ? null : plugIn(added.robot, [added.n]);
}
