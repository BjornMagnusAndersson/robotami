// @ts-check
/* ---------------------------------------------------------------
   A robot as saved data, and where each of its parts sits.

   Saved robot (in the save's `robots` list and in share codes):
     { id, v: 1, name,
       parts: [ { n: 1, part: 'chassis-car3', paint },                  the first part is the root
                { n: 2, part: 'brain', on: [1, 'top'], turn: 0, paint }, on = [parent's n, socket id]
                … ],
       wires: [ { from: 3, to: 1 } ] }                                    power: source n → part n
   n numbers a part inside its robot (wires point at it); it is never reused.
   turn = quarter turns (0–3) around the socket's normal.
   paint = { main, metal, stripe: { pattern, color } | null, glow? }; missing slots use the part's own default
   (glow = the colour of the part's own lights, a key of GLOWS; left out = cyan).
   Only ids are saved (part, socket, colour), so NEVER rename one (RA-S06 when one is gone).
   cleanRobot() is for BUILDING only: it drops what it doesn't know. Never write its result back to the save – the
   save keeps the original, so a robot from a newer game version (or after a fixed mistake) comes back whole.

   Rigid groups: parts screwed together move as one physics body. Each moving piece of a part (a wheel, a servo's
   disk: its `links`) starts a new group, joined to its parent's group by a joint. Every group's frame is a plain
   shift to its joint point (no rotation), so all groups share the robot's axes when the robot is built.
   --------------------------------------------------------------- */
import { Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { PARTS } from './registry.js';
import { GEMS, METALS, GLOWS } from '../gfx/paint.js';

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
 * Turn whatever was saved (or came in a share code) into a robot the game can build. Unknown parts, sockets and
 * colours are left out and reported (RA-S06); a part whose parent is gone falls off with it; one part per socket;
 * at most MAX_PARTS parts; wires only from a power source to a part that uses power.
 * @param {SavedRobot} r
 * @param {LogProblem} report
 * @returns {SavedRobot}
 */
export function cleanRobot(r, report) {
  const out = { id: String(r?.id ?? ''), v: ROBOT_VERSION, name: typeof r?.name === 'string' ? r.name.slice(0, 40) : '', parts: [], wires: [] };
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
      const part = { n: p.n, part: p.part, ...(root ? {} : { on: [p.on[0], p.on[1]], turn: [0, 1, 2, 3].includes(p.turn) ? p.turn : 0 }), paint: cleanPaint(p.paint, def, report) };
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

const UP = new Vector3(0, 1, 0);
const H = Math.SQRT1_2;
// quarter turns about +Y as exact quaternions (no sin/cos), so every browser places parts on the very same bits
const QUARTER_TURNS = [[0, 0, 0, 1], [0, H, 0, H], [0, 1, 0, 0], [0, H, 0, -H]];

/**
 * The matrix that puts a part on a socket: origin at the socket, +Y along its normal, then `turn` quarter turns.
 * @param {Socket} socket
 * @param {number} turn
 */
export function onSocket(socket, turn) {
  const align = new Quaternion().setFromUnitVectors(UP, new Vector3(...socket.normal));
  const spin = new Quaternion(...QUARTER_TURNS[turn]);
  return new Matrix4().compose(new Vector3(...socket.pos), align.multiply(spin), new Vector3(1, 1, 1));
}

/**
 * Where every part of a (cleaned) robot sits, and its rigid groups.
 * Returns { parts: [{ n, def, paint, matrix, group }], groups: Map key → { key, frame, parent, joint } }.
 * matrix = the part in robot space; group = the key of the rigid group it belongs to;
 * frame = the group's frame in robot space (a shift); joint = { part n, link name, link def, axis in robot space }.
 * @param {SavedRobot} robot  a cleaned robot (cleanRobot)
 */
export function placeParts(robot) {
  const groups = new Map([[MAIN, { key: MAIN, frame: new Matrix4(), parent: null, joint: null }]]);
  /** @type {Map<number, PlacedPart>} */
  const placed = new Map();
  for (const p of robot.parts) {
    const def = PARTS.get(p.part);
    let matrix = new Matrix4(), group = MAIN;
    if (p.on) {
      const parent = placed.get(p.on[0]);
      const socket = parent.def.sockets.find(s => s.id === p.on[1]);
      matrix = parent.matrix.clone().multiply(onSocket(socket, p.turn));
      group = socket.link ? `${parent.n}:${socket.link}` : parent.group;
    }
    const part = { n: p.n, def, paint: p.paint, matrix, group };
    placed.set(p.n, part);
    const turn = new Quaternion().setFromRotationMatrix(matrix);
    for (const [name, link] of Object.entries(def.links)) {
      const at = new Vector3(...link.pos).applyMatrix4(matrix);
      groups.set(`${p.n}:${name}`, {
        key: `${p.n}:${name}`, frame: new Matrix4().makeTranslation(at), parent: group,
        joint: { n: p.n, name, link, axis: new Vector3(...link.axis).applyQuaternion(turn) },
      });
    }
  }
  return { parts: [...placed.values()], groups };
}
