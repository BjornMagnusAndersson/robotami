// @ts-check
/* ---------------------------------------------------------------
   Wheel sides and brain ports (D-103, BRAIN-PLAN). The brain drives
   by side: every wheel on the robot's left half gets one order and
   every wheel on its right half another (tank steering, drive() in
   src/sim/robot.js). So a whole side of loose motor wheels is ONE
   brain port, joined by a Y-cable: a wire into any wheel of a side
   feeds every wheel of that side (feedsOf – the only place that rule
   lives). A wheel on the middle line has no side: it is its own port.
   A ready car's built-in wheels are one part with one motor, so one
   port already; lights take no port at all (the brain gives them no
   orders: they glow whenever they have power).
   The saved robot doesn't change: a plug is saved as one wire per
   wheel of its side (fillSides writes the missing ones down), so an
   older game reading a new robot drives it right, and an old robot's
   per-wheel wires already mean "this side is fed".
   Pure: saved robots in, plain data out (the sides come from where
   the parts sit, placeParts – the same point the physics uses).
   --------------------------------------------------------------- */
import { PARTS } from './registry.js';
import { cleanRobot, placeParts } from './robot.js';

export const MIDDLE = 0.05;                              // a wheel closer than this to the middle line (units) has no side
const PORTLESS = new Set(['none', 'source', 'light']);   // power kinds the brain gives no orders to: they take no port
const REMEMBER = 64;                                     // how many robots' sides are kept worked out (placing parts is slow)
/** @type {Map<string, { side: 'left' | 'right', members: number[], plug: number }[]>} */
const known = new Map();                                 // the sides of the last robots asked about, by where their parts sit

/** True for a plain object. */
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);

/** The wires of a list that look like wires (a damaged save can hold anything). @param {unknown} wires @returns {Wire[]} */
const wiresIn = wires => (Array.isArray(wires) ? wires.filter(isObj) : []);

/** Says nothing: the sides are worked out quietly (the build reports what it drops). */
const quiet = () => {};

/** Which side of the robot a point x across it is on: 'left' (+X), 'right' or 'middle'. @param {number} x */
export const sideOf = x => (x >= MIDDLE ? 'left' : x <= -MIDDLE ? 'right' : 'middle');

/** True for a loose drive wheel: a part with one motor wheel and power of its own (not a ready car's built-in wheels). @param {PartDef} def */
export const isDriveWheel = def => def.power === 'motor' && Object.values(def.links).filter(l => l.joint === 'motor').length === 1;

/** True when this part takes a brain port: it uses power and the brain gives it orders (not a light). @param {PartDef} def */
export const takesPort = def => !PORTLESS.has(def.power);

/**
 * The side groups of a robot (saved data; what this game can't build is left out): [{ side, members, plug }] for the
 * left and the right side that have loose drive wheels – members = their part numbers in the robot's order, plug =
 * the lowest (the wheel a side's plug is drawn on). Middle wheels are in no group.
 * @param {SavedRobot} robot
 * @returns {{ side: 'left' | 'right', members: number[], plug: number }[]}
 */
export function driveSides(robot) {
  const key = JSON.stringify((Array.isArray(robot.parts) ? robot.parts : []).map(p => (isObj(p) ? [p.n, p.part, p.on, p.turn] : 0)));
  if (!known.has(key)) {
    const { parts, groups } = placeParts(cleanRobot(robot, quiet));
    const sides = { left: [], right: [] };
    for (const p of parts) {
      if (!isDriveWheel(p.def)) continue;
      const name = Object.keys(p.def.links).find(k => p.def.links[k].joint === 'motor');
      const side = sideOf(groups.get(`${p.n}:${name}`).frame.elements[12]);
      if (side !== 'middle') sides[side].push(p.n);
    }
    if (known.size >= REMEMBER) known.delete(known.keys().next().value);
    known.set(key, /** @type {const} */ (['left', 'right']).filter(side => sides[side].length).map(side => ({ side, members: sides[side], plug: Math.min(...sides[side]) })));
  }
  return known.get(key).map(g => ({ ...g, members: [...g.members] }));
}

/** Part number → the members of its side (for the members of a side group only). @param {SavedRobot} robot */
const sideMap = robot => new Map(driveSides(robot).flatMap(g => g.members.map(n => [n, g])));

/**
 * The parts that share part n's plug: every wheel of its side (n first), or just n.
 * @param {SavedRobot} robot
 * @param {number} n
 * @returns {number[]}
 */
export function matesOf(robot, n) {
  const members = sideMap(robot).get(n)?.members ?? [];
  return [n, ...members.filter(m => m !== n)];
}

/**
 * The wires with the Y-cable rule applied: each wire into a wheel of a side also runs into every other wheel of that
 * side. The wires given come first, in their order, then the joined ones; none twice. wires = the ones plugged in
 * (the robot's own list unless some are unplugged).
 * @param {SavedRobot} robot
 * @param {Wire[]} [wires]
 * @returns {Wire[]}
 */
export function feedsOf(robot, wires = robot.wires) {
  const side = sideMap(robot), out = [], seen = new Set(), real = wiresIn(wires);
  /** Add the wire from → to, unless it is there already. */
  const add = (from, to) => { if (!seen.has(`${from}>${to}`)) { seen.add(`${from}>${to}`); out.push({ from, to }); } };
  for (const w of real) add(w.from, w.to);
  for (const w of real) for (const n of side.get(w.to)?.members ?? []) add(w.from, n);
  return out;
}

/**
 * How many brain ports a robot uses: one per part the brain gives orders to (takesPort), a whole side of wheels
 * counted once. Wired or not: a port is taken by the part, not by its wire.
 * @param {SavedRobot} robot
 */
export function portsOf(robot) {
  const sides = driveSides(robot), grouped = new Set(sides.flatMap(g => g.members));
  return cleanRobot(robot, quiet).parts.filter(p => takesPort(PARTS.get(p.part)) && !grouped.has(p.n)).length + sides.length;
}

/**
 * The plugs a robot's wires stand for: one per source and side group (a Y-cable plug) or per source and part, as
 * [{ from, to, members, wires }] – to = the part the plug goes into (a side's plug wheel), members = the parts it feeds
 * (the whole side, or just `to`), wires = the indexes of the saved wires it stands for. The side's other members
 * hang off `to` on the Y-cable. wires = the robot's own list unless given.
 * @param {SavedRobot} robot
 * @param {Wire[]} [wires]
 * @returns {{ from: number, to: number, members: number[], wires: number[] }[]}
 */
export function plugsOf(robot, wires = robot.wires) {
  const side = sideMap(robot), plugs = new Map();
  (Array.isArray(wires) ? wires : []).forEach((w, i) => {
    if (!isObj(w)) return;
    const group = side.get(w.to), to = group ? group.plug : w.to, key = `${w.from}>${to}`;
    if (!plugs.has(key)) plugs.set(key, { from: w.from, to, members: group ? group.members : [w.to], wires: [] });
    plugs.get(key).wires.push(i);
  });
  return [...plugs.values()];
}

/**
 * The Y-cable of every side, as links [{ from, to }]: from the side's plug wheel to each of its other wheels. The
 * game fits them (he never lays one), so they come from where the wheels sit, not from the wires: one set per side
 * however many batteries feed it, and there even while no plug is in (then they carry no power).
 * @param {SavedRobot} robot
 * @returns {{ from: number, to: number }[]}
 */
export const linksOf = robot => driveSides(robot).flatMap(g => g.members.filter(n => n !== g.plug).map(to => ({ from: g.plug, to })));

/**
 * The robot with the Y-cables written down: every wheel of a side gets a saved wire from each power source that feeds
 * its side (feedsOf), so the saved robot says what really has power – and an older game, which knows no sides, reads it
 * right. Only adds (never removes) wires from a source the robot has, and only those `may(from, to)` allows (the
 * lesson gate). What powers what doesn't change. Returns the same robot when nothing is missing.
 * @param {SavedRobot} robot
 * @param {(from: number, to: number) => boolean} [may]
 * @returns {SavedRobot}
 */
export function fillSides(robot, may = () => true) {
  const wires = Array.isArray(robot.wires) ? robot.wires : [], had = new Set(wiresIn(wires).map(w => `${w.from}>${w.to}`));
  const source = new Set(cleanRobot(robot, quiet).parts.filter(p => PARTS.get(p.part).power === 'source').map(p => p.n));
  const missing = feedsOf(robot, wires).filter(w => !had.has(`${w.from}>${w.to}`) && source.has(w.from) && may(w.from, w.to));
  return missing.length ? { ...robot, wires: [...wires, ...missing] } : robot;
}
