// @ts-check
/* ---------------------------------------------------------------
   A robot as saved data, and where each of its parts sits.

   Saved robot (in the save's `robots` list and in share codes):
     { id, v: 1, name, personality?,                                    personality: src/parts/personality.js
       parts: [ { n: 1, part: 'chassis-car3', paint },                  the first part is the root
                { n: 2, part: 'brain', on: [1, 'top'], turn: 0, paint }, on = [parent's n, socket id]
                … ],
       wires: [ { from: 3, to: 1 } ] }                                    power: source n → part n
   n numbers a part inside its robot (wires point at it); it is never reused.
   turn = quarter turns (0–3) around the socket's normal. A part that would sink into its parent sits on a spacer,
   which is not saved: it follows from the parent, the socket, the part and its turn (src/parts/seat.js).
   paint = { main, metal, stripe: { pattern, color } | null, glow? }; missing slots use the part's own default
   (glow = the colour of the part's own lights, a key of GLOWS; left out = cyan).
   gear? = 'fast' | 'strong' on a part with a wheel motor (src/parts/gear.js); left out = the wheel as it always was.
   Only ids are saved (part, socket, colour), so NEVER rename one (RA-S06 when one is gone).
   cleanRobot() is for BUILDING only: it drops what it doesn't know. Never write its result back to the save – the
   save keeps the original, so a robot from a newer game version (or after a fixed mistake) comes back whole.

   Rigid groups: parts screwed together move as one physics body. Each moving piece of a part (a wheel, a servo's
   disk: its `links`) starts a new group, joined to its parent's group by a joint – or, for a piece that hangs from
   another of the part's own pieces (a tentacle's next segment: its link's `on`), to that piece's group. Every
   group's frame is a plain shift to its joint point (no rotation), so all groups share the robot's axes when the robot
   is built.
   --------------------------------------------------------------- */
import { Euler, Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { PARTS, glandsOf } from './registry.js';
import { onSocket, spacerOf } from './seat.js';
import { GEMS, METALS, GLOWS } from '../gfx/paint.js';
import { isPersonality } from './personality.js';
import { isGear, canGearPart } from './gear.js';

export const ROBOT_VERSION = 1;
export const MAX_PARTS = 30;
export const STRIPES = ['racing', 'twin', 'pin', 'bands', 'chevron', 'checker', 'zigzag'];
export const MAIN = 'main';                       // the key of the root's rigid group

/** True for a plain object. */
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * A part's paint with every slot checked: a known colour key, or the part's default; stripes with an unknown pattern
 * are left off. Unknown keys are reported (RA-S06) – they mean someone renamed a colour or a pattern.
 * @param {Paint} p
 * @param {PartDef} def
 * @param {LogProblem} report
 * @returns {Paint}
 */
function cleanPaint(p, def, report) {
  const want = { ...def.paint, ...(isObj(p) ? p : {}) };
  /** The key if it is in one of the lists, else the fallback (reported). */
  const known = (key, lists, fallback) => {
    if (lists.some(l => Object.hasOwn(l, key))) return key;
    if (key !== undefined) report('RA-S06', `colour:${key}`);
    return fallback;
  };
  const striped = isObj(want.stripe) && STRIPES.includes(want.stripe.pattern);
  if (isObj(want.stripe) && !striped) report('RA-S06', `stripe:${want.stripe.pattern}`);
  const stripe = striped ? { pattern: want.stripe.pattern, color: known(want.stripe.color, [GEMS], 'amber') } : null;
  const paint = { main: known(want.main, [GEMS, METALS], def.paint.main), metal: known(want.metal, [METALS], def.paint.metal), stripe };
  // the colour of its own lights is only there once he has chosen one (a robot without it glows cyan)
  if (want.glow !== undefined && known(want.glow, [GLOWS], null)) paint.glow = want.glow;
  return paint;
}

/**
 * A part's gear (src/parts/gear.js) as `{ gear }`, or nothing: it stays only on a part with a wheel motor and only when
 * it is one this game knows. A gear that is left off is reported (RA-S06) – a newer game's, or one on a part that can't.
 * @param {SavedPart} p
 * @param {PartDef} def
 * @param {LogProblem} report
 * @returns {{ gear?: 'fast' | 'strong' }}
 */
function cleanGear(p, def, report) {
  if (p.gear === undefined) return {};
  if (canGearPart(def) && isGear(p.gear)) return { gear: p.gear };
  report('RA-S06', `gear:${p.part}:${String(p.gear).slice(0, 20)}`);
  return {};
}

/**
 * Turn whatever was saved (or came in a share code) into a robot the game can build. Unknown parts, sockets and
 * colours are left out and reported (RA-S06); a part whose parent is gone falls off with it; one part per socket;
 * at most MAX_PARTS parts; wires only from a power source to a part that uses power; a personality this game doesn't
 * know is left off (its id gives it one: characterOf in src/parts/personality.js).
 * @param {SavedRobot} r
 * @param {LogProblem} report
 * @returns {SavedRobot}
 */
export function cleanRobot(r, report) {
  const out = {
    id: String(r?.id ?? ''), v: ROBOT_VERSION, name: typeof r?.name === 'string' ? r.name.slice(0, 40) : '',
    ...(isPersonality(r?.personality) && { personality: r.personality }), parts: [], wires: [],
  };
  const kept = new Map(), used = new Set();
  let waiting = (Array.isArray(r?.parts) ? r.parts : []).filter(isObj);
  const rootN = waiting.find(p => !Array.isArray(p.on))?.n;        // only the first part without a parent is the root
  for (const p of waiting) if (!PARTS.get(p.part)) report('RA-S06', `part:${p.part}`);
  waiting = waiting.filter(p => PARTS.get(p.part) && Number.isInteger(p.n) && p.n > 0);
  // keep adding parts whose parent is already kept (so a child listed before its parent still finds it)
  for (let grew = true; grew && out.parts.length < MAX_PARTS;) {
    grew = false;
    for (const p of waiting) {
      if (kept.has(p.n) || out.parts.length >= MAX_PARTS) continue;
      const def = PARTS.get(p.part);
      const root = !Array.isArray(p.on);
      if (root ? p.n !== rootN : !kept.get(p.on[0])) continue;            // a second root, or parent not (or never) kept yet
      const parent = root ? null : kept.get(p.on[0]);
      const spot = root ? '' : `${p.on[0]}:${p.on[1]}`;
      if (!root && !parent.def.sockets.some(s => s.id === p.on[1])) { report('RA-S06', `socket:${parent.def.id}.${p.on[1]}`); kept.set(p.n, null); continue; }
      if (!root && used.has(spot)) continue;
      used.add(spot);
      const part = {
        n: p.n, part: p.part, ...(root ? {} : { on: [p.on[0], p.on[1]], turn: [0, 1, 2, 3].includes(p.turn) ? p.turn : 0 }),
        paint: cleanPaint(p.paint, def, report), ...cleanGear(p, def, report),
      };
      kept.set(p.n, { def, part });
      out.parts.push(part);
      grew = true;
    }
  }
  const seen = new Set();
  for (const w of Array.isArray(r?.wires) ? r.wires : []) {
    if (!isObj(w) || !kept.get(w.from) || !kept.get(w.to) || seen.has(`${w.from}>${w.to}`)) continue;
    if (kept.get(w.from).def.power !== 'source' || ['none', 'source'].includes(kept.get(w.to).def.power)) continue;
    seen.add(`${w.from}>${w.to}`);
    out.wires.push({ from: w.from, to: w.to });
  }
  return out;
}

// the way a cable likes to leave a part: up – from a part that uses power also a little to the back, towards the
// battery that mostly sits there; a power source's cables go every way, so of level ports it keeps its own
const CABLE_SIDE = { in: new Vector3(0, 1, -0.5), out: new Vector3(0, 1, 0) };

/**
 * Where the power port of a part placed by `matrix` is, in robot space: { pos, dir } (dir: the way its cable leaves),
 * or null for a part without one. A part with twin ports (more glands, each facing another way: a servo's on its
 * other side, a wheel hub's at its front, a claw's on both sides of its palm) takes its cable in a gland it can run
 * straight out of – `blocked` ({ pos, dir } → true) says when a part stands right in front of one (a car's own wheel behind a lamp
 * on its side) – that doesn't face down, and of those in the one that faces up the most (when there is none: of them
 * all); side by side, a part's the one at the back, a battery's its own port (CABLE_SIDE). So whichever way it is
 * turned on a side its cable never leaves straight down into what it sits on or the floor, nor straight into a
 * neighbour. A gland facing one side has a twin facing the other, so its mirror image (Spegla) has the mirror gland.
 * Without a twin it is its one port.
 * @param {PartDef} def
 * @param {Matrix4} matrix
 * @param {(end: { pos: Vector3, dir: Vector3 }) => boolean} blocked
 */
export function portAt(def, matrix, blocked) {
  if (!def.port) return null;
  const side = CABLE_SIDE[def.power === 'source' ? 'out' : 'in'];
  const glands = glandsOf(def).map(({ pos, dir }) => ({
    pos: new Vector3(...pos).applyMatrix4(matrix), dir: new Vector3(...dir).transformDirection(matrix),
  }));
  if (glands.length === 1) return glands[0];
  const free = glands.filter(g => g.dir.y > -0.5 && !blocked(g));       // (one facing down is never better)
  return (free.length ? free : glands).reduce((best, g) => (g.dir.dot(side) > best.dir.dot(side) + 1e-6 ? g : best));
}

/** The matrix of a collider shape's own position and turn. */
export const shapeMatrix = s => new Matrix4().compose(new Vector3(...(s.pos || [0, 0, 0])),
  new Quaternion().setFromEuler(new Euler(...(s.rot || [0, 0, 0]))), new Vector3(1, 1, 1));

/**
 * The turn that hangs a free hinge's piece plumb: the rotation (in robot space) about the hinge `at`, about its `axis`,
 * that brings the middle of the piece's mass straight below the hinge – where gravity settles it. A piece whose hinge
 * stands upright, or whose mass is already on the hinge's axis, has no plumb way: no turn. `matrix` is the part's,
 * `link` the piece (its shapes are spread by its mass equally, as buildRobot gives them).
 * @param {Link} link
 * @param {Matrix4} matrix
 * @param {Vector3} at
 * @param {Vector3} axis
 */
function plumbTurn(link, matrix, at, axis) {
  const way = axis.clone().normalize(), out = new Vector3(), down = new Vector3(0, -1, 0).addScaledVector(way, way.y);
  for (const s of link.collider) out.add(new Vector3(...(s.pos || [0, 0, 0])));
  out.divideScalar(link.collider.length).applyMatrix4(new Matrix4().multiplyMatrices(matrix, new Matrix4().makeTranslation(...link.pos))).sub(at);
  out.addScaledVector(way, -out.dot(way));
  if (out.length() < 1e-3 || down.length() < 0.1) return new Matrix4();
  const angle = Math.atan2(way.dot(out.clone().cross(down)), out.dot(down));
  return new Matrix4().makeTranslation(at).multiply(new Matrix4().makeRotationAxis(way, angle)).multiply(new Matrix4().makeTranslation(at.clone().negate()));
}

/**
 * What takes a place in robot space (as the robot was built) to the same place in the body's own frame as the body
 * sits at the start: the inverse of its frame, after its rest turn (a fork hangs plumb: plumbTurn).
 * @param {{ frame: Matrix4, rest: Matrix4 }} body   a body of a built robot (or a group of placeParts)
 */
export const intoBody = body => body.frame.clone().invert().multiply(body.rest);

/**
 * Where every part of a (cleaned) robot sits, and its rigid groups.
 * Returns { parts: [{ n, def, paint, matrix, group, spacer }], groups: Map key → { key, frame, rest, parent, joint } }.
 * matrix = the part in robot space (on its spacer, if it has one); group = the key of the rigid group it belongs to;
 * spacer = the spacer it sits on when it would sink into its parent ({ height, size }, or null: src/parts/seat.js);
 * frame = the group's frame in robot space (a shift); rest = the turn (in robot space, about the group's joint point)
 * from how it was built to how it sits at the start: none, except for a free hinge's group (plumbTurn); joint = { part n,
 * link name, link def, axis in robot space }.
 * @param {SavedRobot} robot  a cleaned robot (cleanRobot)
 */
export function placeParts(robot) {
  const groups = new Map([[MAIN, { key: MAIN, frame: new Matrix4(), rest: new Matrix4(), parent: null, joint: null }]]);
  /** @type {Map<number, PlacedPart>} */
  const placed = new Map();
  for (const p of robot.parts) {
    const def = PARTS.get(p.part);
    let matrix = new Matrix4(), group = MAIN, spacer = null;
    if (p.on) {
      const parent = placed.get(p.on[0]);
      const socket = parent.def.sockets.find(s => s.id === p.on[1]);
      spacer = spacerOf(parent.def, socket, def, p.turn);
      matrix = parent.matrix.clone().multiply(onSocket(socket, p.turn, spacer?.height));
      group = socket.link ? `${parent.n}:${socket.link}` : parent.group;
    }
    const part = { n: p.n, def, paint: p.paint, matrix, group, spacer, ...(p.gear && { gear: p.gear }) };
    placed.set(p.n, part);
    const turn = new Quaternion().setFromRotationMatrix(matrix);
    for (const [name, link] of Object.entries(def.links)) {
      const at = new Vector3(...link.pos).applyMatrix4(matrix);
      const axis = new Vector3(...link.axis).applyQuaternion(turn);
      groups.set(`${p.n}:${name}`, {
        key: `${p.n}:${name}`, frame: new Matrix4().makeTranslation(at), rest: link.joint === 'hang' ? plumbTurn(link, matrix, at, axis) : new Matrix4(),
        parent: link.on ? `${p.n}:${link.on}` : group, joint: { n: p.n, name, link, axis, ...(p.gear && { gear: p.gear }) },
      });
    }
  }
  return { parts: [...placed.values()], groups };
}
