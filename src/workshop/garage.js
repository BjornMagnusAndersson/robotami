// @ts-check
/* ---------------------------------------------------------------
   The garage (Bílskúr): his robots as a list, and what can happen to
   it – a new robot from a base, a copy, a robot thrown in the recycle
   bin and fetched back again, a name.
   The save keeps two lists: `robots` (the first one is the robot on
   the assembly pad, so the rest of the game keeps working with
   robots[0]) and `recycled` (the bin: the last BIN_SIZE robots thrown
   away, newest first). Limits (DESIGN.md "Limits"): at most
   MAX_ROBOTS robots in the garage – checked here, where robots are
   added, so a robot is never added only to vanish later; a robot that
   comes as a gift joins even a full garage (a gift is never lost,
   D-104); the last robot can't be thrown away.
   Plain data in, plain data out (the robot format is in
   src/parts/robot.js); nothing here draws or saves, so it is all
   unit-tested.
   --------------------------------------------------------------- */
import { PARTS } from '../parts/registry.js';
import { cleanRobot, ROBOT_VERSION } from '../parts/robot.js';
import { addPart, freeSockets, plugIn } from './edit.js';
import { needsPower } from '../sim/power.js';
import { paintFor } from './place.js';
import { BIN_SIZE } from '../core/save.js';
import { withId } from '../parts/personality.js';

export const MAX_ROBOTS = 12;        // robots in the garage
export const NAME_LENGTH = 20;       // letters in a robot's name

let lastMade = 0;                    // the time in the last id given (the next one is always later)

/**
 * A new id for a saved robot: 'r', the time it was made (a millisecond later than the last id, if need be, so ids
 * made in the same moment still sort in the order they were made) and a random bit (so two are never the same).
 * @returns {string}
 */
export function freshId() {
  lastMade = Math.max(Date.now(), lastMade + 1);
  return `r${lastMade.toString(36)}${Math.floor(Math.random() * 1296).toString(36).padStart(2, '0')}`;
}

/** True when the robot can be built: the game knows its base (the first part). A robot from a newer game may not. @param {SavedRobot} robot */
export const canBuild = robot => cleanRobot(robot, () => {}).parts.length > 0;

/** The parts a new robot can start from: every base (the chassis family) in the catalogue. */
export const bases = () => PARTS.all().filter(d => d.family === 'chassis');

/** The number of parts the save lists for a robot (also the ones this game doesn't know). @param {SavedRobot} robot */
export const partCount = robot => (Array.isArray(robot?.parts) ? robot.parts.filter(p => p && typeof p === 'object').length : 0);

/**
 * A name as he typed it, tidied: no spaces at the ends or twice in a row, at most NAME_LENGTH letters.
 * @param {string} text
 * @returns {string}
 */
export function cleanName(text) {
  return [...String(text ?? '').replace(/\s+/g, ' ').trim()].slice(0, NAME_LENGTH).join('').trim();
}

/**
 * A name no robot in the list has yet: `base` itself, or 'base 2', 'base 3' … – a copy of 'Bolti 2' is 'Bolti 3', not
 * 'Bolti 2 2' (cut so it still fits).
 * @param {string} base
 * @param {SavedRobot[]} robots
 * @returns {string}
 */
export function freeName(base, robots) {
  const taken = new Set(robots.map(r => r?.name));
  if (base && !taken.has(base)) return base;
  const stem = cleanName(base).replace(/ \d+$/, '');
  for (let k = 2; ; k++) {
    const name = `${stem.slice(0, NAME_LENGTH - String(k).length - 1)} ${k}`.trim();
    if (!taken.has(name)) return name;
  }
}

/**
 * What a new robot gets on its base so it drives at once (KID-REVIEW #1, the ready car of D-013), in this order, each
 * part on the first of its sockets the base has free: the brain on top (on a flat top its front, so the battery fits
 * behind it), a battery box behind (on the ready cars' back, as on the starter robot) – and, on a base with no motor of
 * its own, two Hjól on its drive axle and a Kúluhjól under its front (that stands level: PARTS.md "Wheels").
 */
const READY = [{ part: 'brain', on: ['top-front', 'top'] }, { part: 'power-aa', on: ['top-back', 'back'] }];
const WHEELS = [{ part: 'mover-wheel', on: ['left'] }, { part: 'mover-wheel', on: ['right'] }, { part: 'mover-caster', on: ['bottom-front'] }];

/**
 * A new robot on base part `baseId`, ready to drive: a brain, a battery box and – on a base without a motor – wheels
 * (READY, WHEELS), each plugged in as a part he adds plugs itself in (plugIn: the battery wired to every part that
 * uses power). The parts take the base's colours, as a new part does in the build screen (a battery keeps its own).
 * id and name as given.
 * @param {string} baseId
 * @param {{ id: string, name: string }} names
 * @returns {SavedRobot}
 */
export function newRobot(baseId, { id, name }) {
  const def = PARTS.get(baseId);
  /** @type {SavedRobot} */
  let robot = { id, v: ROBOT_VERSION, name, parts: [{ n: 1, part: baseId, paint: structuredClone(def.paint) }], wires: [], lastN: 1 };
  for (const { part, on } of needsPower(def) ? READY : [...READY, ...WHEELS]) {
    const free = freeSockets(robot).map(f => f.socket), socket = on.find(s => free.includes(s));
    if (!socket) continue;
    const added = addPart(robot, { part, on: [1, socket], paint: paintFor(robot, 1, PARTS.get(part)) });
    robot = plugIn(added.robot, [added.n]);
  }
  return robot;
}

/**
 * A copy of a robot (everything but its id, which is new) with a name of its own ('Bolti 2') – and the same
 * personality (withId: a twin, not a stranger).
 * @param {SavedRobot} robot
 * @param {SavedRobot[]} robots
 * @param {string} id
 * @param {string} unnamed  the name for a copy of a robot without one
 * @returns {SavedRobot}
 */
export function copyRobot(robot, robots, id, unnamed) {
  return { ...withId(structuredClone(robot), id), name: freeName(robot.name || unnamed, robots) };
}

/**
 * The robots as the garage changes them: the list as saved, or – while he has never changed anything – the ready
 * robot on the pad, made his own with a new id (so it stays in the garage when another robot comes on) and the
 * personality it had (withId).
 * @param {SavedRobot[]} robots
 * @param {SavedRobot} ready
 * @param {string} id
 * @returns {SavedRobot[]}
 */
export const owned = (robots, ready, id) => (robots.length ? robots : [withId(ready, id)]);

/**
 * The list with robot i first (the robot on the pad).
 * @param {SavedRobot[]} robots
 * @param {number} i
 */
export const toFront = (robots, i) => [robots[i], ...robots.filter((_, k) => k !== i)];

/**
 * Add a robot to the garage; it goes first (onto the pad). Returns { robots } – or { why: 'full' } when the garage
 * already holds MAX_ROBOTS (the list is never made longer than that).
 * @param {SavedRobot[]} robots
 * @param {SavedRobot} robot
 * @returns {{ robots?: SavedRobot[], why?: 'full' }}
 */
export const addRobot = (robots, robot) => (robots.length >= MAX_ROBOTS ? { why: 'full' } : { robots: [robot, ...robots] });

/**
 * A robot that came as a gift joins the garage: on the shelf after the others (the robot on the pad stays where it
 * is) – also past MAX_ROBOTS when the garage is full (D-104: a gift is never lost; the bin would let it go). Returns
 * the new list.
 * @param {SavedRobot[]} robots
 * @param {SavedRobot} robot
 * @returns {SavedRobot[]}
 */
export const receive = (robots, robot) => [...robots, robot];

/**
 * Throw robot i into the recycle bin (newest first; only the last BIN_SIZE stay). Returns { robots, recycled } – or
 * { why: 'last' } when it is his only robot.
 * @param {SavedRobot[]} robots
 * @param {SavedRobot[]} recycled
 * @param {number} i
 * @returns {{ robots?: SavedRobot[], recycled?: SavedRobot[], why?: 'last' }}
 */
export function throwAway(robots, recycled, i) {
  if (robots.length < 2 || !robots[i]) return { why: 'last' };
  return { robots: robots.filter((_, k) => k !== i), recycled: [robots[i], ...recycled].slice(0, BIN_SIZE) };
}

/**
 * Fetch robot j back from the bin; it goes first (onto the pad). Returns { robots, recycled } – or { why: 'full' }.
 * @param {SavedRobot[]} robots
 * @param {SavedRobot[]} recycled
 * @param {number} j
 * @returns {{ robots?: SavedRobot[], recycled?: SavedRobot[], why?: 'full' }}
 */
export function restore(robots, recycled, j) {
  if (!recycled[j]) return { robots, recycled };
  const added = addRobot(robots, recycled[j]);
  return added.why ? added : { robots: added.robots, recycled: recycled.filter((_, k) => k !== j) };
}

/**
 * The order of the shelf: the robots' places in the list, sorted by when they were made (an id starts with the
 * time it was made), so the cards stay where they are when another robot comes onto the pad.
 * @param {SavedRobot[]} robots
 * @returns {number[]}
 */
export const shelfOrder = robots => robots.map((_, i) => i).sort((a, b) => (robots[a].id < robots[b].id ? -1 : robots[a].id > robots[b].id ? 1 : a - b));

/**
 * The list ready for the pad (at the start): a robot the game can build goes first. When none can be built (all
 * from a newer game), a copy of the ready robot is put first if there is room (made his own with `id`), so the pad
 * never stands empty. Robots are never taken away.
 * @param {SavedRobot[]} robots
 * @param {SavedRobot} ready
 * @param {string} id
 * @returns {SavedRobot[]}
 */
export function padReady(robots, ready, id) {
  if (!robots.length || canBuild(robots[0])) return robots;
  const i = robots.findIndex(canBuild);
  if (i > 0) return toFront(robots, i);
  return addRobot(robots, withId(ready, id)).robots ?? robots;
}

/**
 * True when `name` is no name of his own yet: none, or the name a new robot gets (`unnamed`: 'Vélmenni',
 * 'Vélmenni 2' …). Naming such a robot is the moment it gets its personality (src/ui/garage.js).
 * @param {string | undefined} name
 * @param {string} unnamed
 */
export const unnamedYet = (name, unnamed) => !name || name === unnamed || (name.startsWith(`${unnamed} `) && /^\d+$/.test(name.slice(unnamed.length + 1)));

/**
 * A name from the name machine: a first part and a second part, joined ('Bolta' + 'Bjartur' → 'Bolta-Bjartur').
 * @param {string} first
 * @param {string} second
 */
export const machineName = (first, second) => cleanName(`${first}-${second}`);
