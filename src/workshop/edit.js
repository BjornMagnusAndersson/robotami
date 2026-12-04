// @ts-check
/* ---------------------------------------------------------------
   Changing a robot's saved data in the workshop: add a part on a
   socket, take one off (with everything on it), turn it, mirror it
   to the other side, lay or pull a power wire – and undo.
   Plain data in, plain data out (the format is in src/parts/robot.js);
   nothing here draws, so it is all unit-tested. Every change returns
   a NEW robot and leaves the one passed in untouched, so undo only
   has to remember the robots it saw.
   Like painting (repaint.js), changes work on the robot as saved:
   parts this game version doesn't know stay in the data (they fall
   off only when the robot is built).
   --------------------------------------------------------------- */
import { PARTS } from '../parts/registry.js';
import { MAX_PARTS } from '../parts/robot.js';

export const BRAIN_PORTS = 8;        // how many parts that use power one brain can run (DESIGN.md "Limits")
const UNDO_STEPS = 40;               // how many changes undo remembers

/** True for a plain object. */
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);

/** The socket on the other side: 'left' ↔ 'right' ('top-front-left' → 'top-front-right'); others stay the same. */
export const otherSide = id => String(id).replace(/left|right/, side => (side === 'left' ? 'right' : 'left'));

/** The saved parts that look like parts (a damaged save can hold anything). */
const partsOf = robot => (Array.isArray(robot?.parts) ? robot.parts.filter(p => isObj(p) && Number.isInteger(p.n)) : []);

/** True when part p uses power (needs a wire and a brain port). */
const usesPower = def => !['none', 'source'].includes(def.power);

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
 * Why these parts (ids; a mirror adds a whole branch at once) can't be added to the robot now, or null when they
 * can: 'full' (more than MAX_PARTS parts), 'ports' (more than BRAIN_PORTS parts that use power) or 'brain' (a
 * second brain).
 * @param {SavedRobot} robot
 * @param {string[]} partIds
 * @returns {'full' | 'ports' | 'brain' | null}
 */
export function whyNot(robot, partIds) {
  const adding = partIds.map(id => PARTS.get(id));
  const all = [...partsOf(robot).map(p => PARTS.get(p.part)).filter(Boolean), ...adding];
  if (all.length > MAX_PARTS) return 'full';
  if (adding.some(usesPower) && all.filter(usesPower).length > BRAIN_PORTS) return 'ports';
  if (adding.some(d => d.family === 'brain') && all.filter(d => d.family === 'brain').length > 1) return 'brain';
  return null;
}

/**
 * Add a part on a free socket. add = { part: id, on: [parent n, socket id], turn?: 0–3, paint? } (no paint = the
 * part's own colours). Returns { robot, n } – the new robot and the new part's number – or { robot, n: null,
 * why } when it can't go there ('socket': taken or unknown, or a reason from whyNot()).
 * @param {SavedRobot} robot
 * @param {{ part: string, on: [number, string], turn?: number, paint?: Paint }} add
 * @returns {{ robot: SavedRobot, n: number | null, why?: string }}
 */
export function addPart(robot, { part, on, turn = 0, paint }) {
  const def = PARTS.get(part);
  if (!def || !freeSockets(robot).some(f => f.n === on[0] && f.socket === on[1])) return { robot, n: null, why: 'socket' };
  const why = whyNot(robot, [part]);
  if (why) return { robot, n: null, why };
  const n = nextN(robot);
  /** @type {SavedPart} */
  const added = { n, part, on: [on[0], on[1]], turn: [0, 1, 2, 3].includes(turn) ? turn : 0, paint: structuredClone(paint ?? def.paint) };
  return { robot: { ...robot, lastN: n, parts: [...robot.parts, added] }, n };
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
 * or { robot, ns: [], why } ('side': no free other side, or a reason from whyNot()).
 * @param {SavedRobot} robot
 * @param {number} n
 * @returns {{ robot: SavedRobot, ns: number[], why?: string }}
 */
export function mirrorPart(robot, n) {
  const spot = mirrorSpot(robot, n);
  if (!spot) return { robot, ns: [], why: 'side' };
  const branch = branchOf(robot, n), parts = partsOf(robot).filter(p => branch.has(p.n) && PARTS.get(p.part));
  const why = whyNot(robot, parts.map(p => p.part));
  if (why) return { robot, ns: [], why };
  const copyOf = new Map();
  let next = nextN(robot);
  for (const p of parts) copyOf.set(p.n, next++);
  const copies = parts.map(p => ({
    ...structuredClone(p), n: copyOf.get(p.n), turn: (4 - (p.turn ?? 0)) % 4,
    on: p.n === n ? spot : [copyOf.get(p.on[0]), otherSide(p.on[1])],
  }));
  const wires = (robot.wires ?? []).filter(w => copyOf.has(w?.to)).map(w => ({ from: copyOf.get(w.from) ?? w.from, to: copyOf.get(w.to) }));
  return { robot: { ...robot, lastN: next - 1, parts: [...robot.parts, ...copies], wires: [...(robot.wires ?? []), ...wires] }, ns: copies.map(c => c.n) };
}

/**
 * Lay a power wire from source part `from` to part `to`. Returns the new robot, or the same one when the wire is
 * already there or doesn't make sense (not a source, or a part that uses no power).
 * @param {SavedRobot} robot
 * @param {number} from
 * @param {number} to
 * @returns {SavedRobot}
 */
export function addWire(robot, from, to) {
  const parts = partsOf(robot), a = PARTS.get(parts.find(p => p.n === from)?.part), b = PARTS.get(parts.find(p => p.n === to)?.part);
  const wires = robot.wires ?? [];
  if (a?.power !== 'source' || !b || !usesPower(b) || wires.some(w => w?.from === from && w?.to === to)) return robot;
  return { ...robot, wires: [...wires, { from, to }] };
}

/**
 * Pull out the power wire from part `from` to part `to` (the same robot comes back if there is none).
 * @param {SavedRobot} robot
 * @param {number} from
 * @param {number} to
 * @returns {SavedRobot}
 */
export function removeWire(robot, from, to) {
  const wires = robot.wires ?? [];
  return wires.some(w => w?.from === from && w?.to === to) ? { ...robot, wires: wires.filter(w => !(w?.from === from && w?.to === to)) } : robot;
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
 * D-077): the part on the first free socket that faces forward (the base's front first), turned as it comes, with a
 * wire from the robot's first power source (none: no wire – it gets no power, as it would if he built it so).
 * Returns the new robot, or null when nothing faces forward free or the part can't go on (whyNot). Nothing is saved:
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
  if (added.n === null) return null;
  const source = parts.find(p => PARTS.get(p.part)?.power === 'source');
  return source ? addWire(added.robot, source.n, added.n) : added.robot;
}
