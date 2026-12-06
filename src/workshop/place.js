// @ts-check
/* ---------------------------------------------------------------
   Placing parts on the build screen, worked out without drawing
   anything (so it is all unit-tested): the tray's tabs, where the
   free sockets of a built robot are and how a new part would sit on
   each (on a spacer where it would sink in), which parts it could
   take the place of (a part of its own kind: swapSpots), which
   socket a finger is near, the paint a new part gets, and the facts
   on a part's info card.

   The paint rule: a new part wears the robot's colours – the coat,
   metal, stripes and light colour of the part it goes on – so what he
   adds matches what he has. Parts whose colour tells what they are
   (power sources are blue, the Lóð is an onyx and brass weight) keep
   their own, and don't pass theirs on: a part on a battery box takes
   the colours of the part under the box.
   --------------------------------------------------------------- */
import { Matrix4, Vector3 } from 'three/webgpu';
import { PARTS, TABS, tabOf, undriven } from '../parts/registry.js';
import { onSocket, spacerOf } from '../parts/seat.js';
import { freeSockets, canSwap } from './edit.js';
import { MAIN } from '../parts/robot.js';

export const SNAP_PX = 70;                              // a finger this close (screen pixels) to a socket's ring snaps onto it
const RING = { s: 0.32, m: 0.48, l: 0.7 };              // the radius of a socket's ring by its size (units)
const OFF_AXIS = 0.3;                                   // a socket this far (units) from its joint's axis swings round it

/** True for a part that keeps its own colours (see the top of this file): a power source, or the Lóð (D-117). @param {PartDef | undefined} def */
const keepsOwn = def => def?.family === 'power' || def?.id === 'ballast';

/** True for a plain object. */
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);

/** True when a part has moving pieces of its own that turn (a servo, a wheel, a claw – not a tentacle's springy segments or a fork's free hinge). @param {PartDef} def */
const moves = def => Object.values(def.links).some(link => !undriven(link));

/**
 * The tray: the tabs that have parts, in the order of TABS, each with its parts – [{ tab, parts: [def] }]. In a tab the
 * parts that move by themselves come first (the servo next to the turntable, then the arms they move); otherwise they
 * keep the catalogue's order.
 * @param {PartDef[]} defs
 */
export function trayOf(defs) {
  return TABS.map(tab => ({ tab, parts: defs.filter(d => tabOf(d) === tab).sort((a, b) => Number(moves(b)) - Number(moves(a))) }))
    .filter(g => g.parts.length);
}

/**
 * The free sockets of a robot, where they are on it as built:
 * [{ n, socket, parent, size, radius, pos, normal, matrix, body, turns, swing, turn, swap }] in the robot's own space.
 * robot = the saved robot (which sockets are free); built = what buildRobot() made of it (where its parts are).
 * parent = the definition of the part the socket is on; matrix puts a new part (turned `turn`: 0 here) on the socket;
 * radius is the size of its ring. body = the key of the moving body the socket moves with (a servo's disk, or the disk
 * an arm rides on), or null when it is on the robot's main body; turns = that body's joint, { pivot, axis } (or null);
 * swing = the socket sits off that axis, so what goes on it swings round in a big arc (a servo's horn) rather than
 * twisting on the spot (the middle of its disk). swap = null (see swapSpots).
 * @param {SavedRobot} robot
 * @param {Built} built
 */
export function socketSpots(robot, built) {
  const parts = new Map(built.parts.map(p => [p.n, p]));
  return freeSockets(robot).filter(f => parts.has(f.n)).map(({ n, socket }) => spotOf(built, parts.get(n), socket, 0, null));
}

/**
 * The parts of a robot that part `id` can take the place of (canSwap in edit.js: a part of its kind – his Servó for a
 * Kraftservó), as spots like socketSpots' – the socket each sits on, turned as it is (`turn`), with `swap` = its number –
 * so the new part's hologram shows exactly where it would sit. The base (on no socket) is never one.
 * @param {SavedRobot} robot
 * @param {Built} built
 * @param {string} id
 */
export function swapSpots(robot, built, id) {
  const parts = new Map(built.parts.map(p => [p.n, p]));
  return robot.parts.filter(p => isObj(p) && Array.isArray(p.on) && parts.has(p.on[0]) && parts.has(p.n) && canSwap(robot, p.n, id))
    .map(p => spotOf(built, parts.get(p.on[0]), p.on[1], p.turn ?? 0, p.n));
}

/**
 * One spot (see socketSpots): socket `socket` of the built part `part`, where a part turned `turn` goes; swap = the
 * number of the part sitting there that it would take the place of, or null.
 * @param {Built} built
 * @param {PlacedPart} part
 * @param {string} socket
 * @param {number} turn
 * @param {number | null} swap
 */
function spotOf(built, part, socket, turn, swap) {
  const s = part.def.sockets.find(k => k.id === socket);
  const matrix = part.matrix.clone().multiply(onSocket(s, turn)), pos = new Vector3().setFromMatrixPosition(matrix);
  const body = s.link ? `${part.n}:${s.link}` : part.group === MAIN ? null : part.group, turns = body && turnsOf(built, body);
  return {
    n: part.n, socket, parent: part.def, size: s.size, radius: RING[s.size] ?? RING.m, matrix, pos, turn, swap,
    normal: new Vector3(0, 1, 0).transformDirection(matrix), body, turns, swing: !!turns && offAxis(turns, pos) > OFF_AXIS,
  };
}

/** The joint of body `key` of a built robot, in the robot's space: { pivot, axis (unit) }. @param {Built} built @param {string} key */
function turnsOf(built, key) {
  const { frame, joint } = built.bodies.find(b => b.key === key);
  return { pivot: new Vector3().setFromMatrixPosition(frame), axis: joint.axis.clone().normalize() };
}

/** How far a point is from a joint's turning axis. @param {{ pivot: Vector3, axis: Vector3 }} turns @param {Vector3} point */
function offAxis({ pivot, axis }, point) {
  const p = point.clone().sub(pivot);
  return p.addScaledVector(axis, -p.dot(axis)).length();
}

/**
 * Where part `def` would sit on a socket spot (from socketSpots or swapSpots; turned as the spot says): { matrix,
 * spacer } – on the spacer it would get there (src/parts/seat.js), or right on the socket (spacer null).
 * @param {ReturnType<typeof socketSpots>[number]} spot
 * @param {PartDef} def
 */
export function seatOn(spot, def) {
  const spacer = spacerOf(spot.parent, spot.parent.sockets.find(k => k.id === spot.socket), def, spot.turn);
  return { matrix: spot.matrix.clone().multiply(new Matrix4().makeTranslation(0, spacer?.height ?? 0, 0)), spacer };
}

/**
 * The socket a point (x, y) of the screen is near: seen = the sockets as the screen shows them, [{ x, y, facing }]
 * (pixels; facing = how much the socket faces the camera, 1 straight at it, below 0 turned away). Returns the index of
 * the nearest one within `reach` pixels, or -1. Sockets turned away are hidden behind the robot and never chosen; one
 * seen edge-on loses against one facing the camera at the same distance.
 * @param {{ x: number, y: number, facing: number }[]} seen
 * @param {number} x
 * @param {number} y
 * @param {number} [reach]
 * @returns {number}
 */
export function nearest(seen, x, y, reach = SNAP_PX) {
  let best = -1, score = Infinity;
  seen.forEach((s, i) => {
    const d = Math.hypot(s.x - x, s.y - y), rank = d + (s.facing < 0.25 ? reach / 2 : 0);
    if (s.facing > -0.1 && d < reach && rank < score) { best = i; score = rank; }
  });
  return best;
}

/**
 * The paint for a new part `def` that goes on part number `parentN` of the saved robot (see the top of this file).
 * @param {SavedRobot} robot
 * @param {number} parentN
 * @param {PartDef} def
 * @returns {Paint}
 */
export function paintFor(robot, parentN, def) {
  const own = structuredClone(def.paint);
  if (keepsOwn(def)) return own;
  const parts = (Array.isArray(robot.parts) ? robot.parts : []).filter(isObj);
  let from = parts.find(p => p.n === parentN);
  // past parts that keep their own colours, down towards the base (at most once round every part: a damaged save could loop)
  for (let hops = 0; from && keepsOwn(PARTS.get(from.part)) && hops < parts.length; hops++) {
    from = Array.isArray(from.on) ? parts.find(p => p.n === from.on[0]) : null;
  }
  if (!from) return own;
  const theirs = { ...PARTS.get(from.part)?.paint, ...(isObj(from.paint) ? from.paint : {}) };
  const paint = { ...own, main: theirs.main ?? own.main, metal: theirs.metal ?? own.metal, stripe: isObj(theirs.stripe) ? { ...theirs.stripe } : null };
  if (theirs.glow) paint.glow = theirs.glow;
  return paint;
}

// a part's weight on its info card, as 1–3 weights (no kilos or decimals for a 2nd-grader, KID-REVIEW #10): from
// this many kg (with its moving pieces) it shows two weights, from this many three
export const HEFT = [0.5, 1.1];

/**
 * The facts on a part's info card: heft (how heavy, as 1–3 weights: see HEFT), level (its ⚡) and power: 'needs' (it
 * uses power), 'gives' (a power source) or 'none'. The power model's numbers (src/sim/power.js) stay off the card.
 * @param {PartDef} def
 */
export function factsOf(def) {
  const kg = def.mass + Object.values(def.links).reduce((sum, link) => sum + (link.mass ?? 0), 0);
  const power = def.power === 'none' ? 'none' : def.power === 'source' ? 'gives' : 'needs';
  return { heft: 1 + HEFT.filter(from => kg >= from).length, level: def.level, power };
}

/**
 * How far the camera must stand from the middle of a ball of radius r to see all of it: vertical field of view fov
 * (degrees), aspect = the width / height of the part of the screen it must fit in; a little room is left round it.
 * @param {number} r
 * @param {number} fov
 * @param {number} aspect
 * @returns {number}
 */
export function fitDistance(r, fov, aspect) {
  const half = (fov * Math.PI) / 360, across = Math.atan(Math.tan(half) * aspect);
  return (r * 1.12) / Math.sin(Math.min(half, across));
}
