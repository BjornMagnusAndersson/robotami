// @ts-check
/* ---------------------------------------------------------------
   How a part sits on a socket of its parent: the matrix that puts it
   there, how far it would reach into its parent, and the spacer that
   lifts it out (B-011, D-067).

   The spacer: on some sockets a part would sink into its parent (a
   wheel on the 3-wheeler's side reaches into the car's own wheel and
   mudguard, a box on the brain's top into its antenna). Weird is
   allowed, so the part still goes on – but it sits on a spacer, a
   chunky metal standoff in the part's own metal paint, which lifts it
   along the socket's normal until it is clear. Nothing about it is
   saved: the spacer follows from the parent, the socket, the part and
   its turn, so a robot saved before loads exactly as before, except
   that a part that sank in now sits on a spacer. The spacer belongs
   to the part it lifts (a finger on it chooses that part, and it wears
   that part's metal) and is solid like any part: a physics shape in
   the body of the socket it stands on.

   How far a part reaches in: both parts are measured by the boxes
   round each of their shapes (each mesh, each glued piece, each bolt),
   in the child's own frame, where the socket's surface is the plane
   y = 0 – so a socket on a slanted or rounded surface is judged along
   its own normal. depth = the deepest any box of the child reaches into
   any box of the parent (the smallest overlap of the three
   directions). A part that reaches in more than OVERLAP gets a spacer
   just tall enough that none of its boxes overlaps one of the parent's
   by more than CLEAR, rounded up to whole steps.
   Every browser must pick the very same spacer, so no edge – OVERLAP
   or a step's – lies on a whole hundredth: parts are drawn in whole
   hundredths of a unit (kept as 32-bit numbers), so a part that
   reached exactly 0.2 in might be 0.2000000003 on one device and
   0.1999999997 on another. tools/test/fuzz.test.mjs checks that no
   part pair is anywhere near an edge.
   --------------------------------------------------------------- */
import { Box3, Group, Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { lookOf, glow } from '../gfx/paint.js';
import { at, roundCylinder, cylinder, bolts } from '../gfx/shapes.js';
import { bakePiece } from '../gfx/merge.js';
import { CAPE } from '../gfx/drape.js';

export const OVERLAP = 0.205;        // a part may reach this far into its parent (units; 2 cm) before it gets a spacer
const CLEAR = 0.05;                  // on its spacer, it reaches no further than this into its parent
const STEPS = 20;                    // spacers come in steps of 1 / STEPS units (5 mm) …
const EDGE = 0.1;                    // … whose edges lie a tenth of a step (half a hundredth) above whole steps
const RADIUS = { s: 0.3, m: 0.36, l: 0.44 };     // the spacer's column by the socket's size (its flanges are FLANGE wider)
const FLANGE = 0.12;
const MASS = 0.2;                    // per unit of height: a light metal tube
const CYAN = 0x3fd8ff;               // the light ring glows the HUD's cyan, like every part's

const UP = new Vector3(0, 1, 0);
const H = Math.SQRT1_2;
// quarter turns about +Y as exact quaternions (no sin/cos), so every browser places parts on the very same bits
const QUARTER_TURNS = [[0, 0, 0, 1], [0, H, 0, H], [0, 1, 0, 0], [0, H, 0, -H]];

/**
 * The matrix that puts a part on a socket: origin at the socket, +Y along its normal, then `turn` quarter turns; lift =
 * how far out along the normal it sits (on its spacer).
 * @param {Socket} socket
 * @param {number} turn
 * @param {number} [lift]
 */
export function onSocket(socket, turn, lift = 0) {
  const normal = new Vector3(...socket.normal), align = new Quaternion().setFromUnitVectors(UP, normal);
  const spin = new Quaternion(...QUARTER_TURNS[turn]);
  return new Matrix4().compose(new Vector3(...socket.pos).addScaledVector(normal, lift), align.multiply(spin), new Vector3(1, 1, 1));
}

const clouds = new Map();
/**
 * The corner points of every separate shape of a part at rest (each mesh, each copy of an instanced mesh, each shape
 * glued into a baked piece), in the part's own space: a list of point lists. Built once per part, in its own paint
 * (stripes change no part's shape: they lie on its surface). A cape's cloth is left out: it drapes round whatever it
 * hangs over (src/gfx/drape.js), so it never lifts a part onto a spacer.
 * @param {PartDef} def
 * @returns {Vector3[][]}
 */
function shapesOf(def) {
  if (clouds.has(def.id)) return clouds.get(def.id);
  const list = [], m = new Matrix4(), v = new Vector3();
  let root;
  try { root = def.build(lookOf(def.paint)); } catch { root = new Group(); }   // a broken part has no shapes (buildRobot reports it: RA-D01)
  root.updateMatrixWorld(true);
  root.getObjectByName(CAPE)?.removeFromParent();
  root.traverse(o => {
    const mesh = /** @type {import('three/webgpu').InstancedMesh} */ (o);
    if (!mesh.isMesh) return;
    const pos = mesh.geometry.attributes.position, glued = mesh.geometry.userData.pieces;
    if (glued) {                                       // a baked piece (gfx/merge.js): each glued shape's box corners
      for (const b of glued) list.push(Array.from({ length: 8 }, (_, j) => new Vector3(j & 1 ? b.max.x : b.min.x, j & 2 ? b.max.y : b.min.y, j & 4 ? b.max.z : b.min.z).applyMatrix4(mesh.matrixWorld)));
      return;
    }
    for (let i = 0; i < (mesh.isInstancedMesh ? mesh.count : 1); i++) {
      if (mesh.isInstancedMesh) mesh.getMatrixAt(i, m).premultiply(mesh.matrixWorld); else m.copy(mesh.matrixWorld);
      list.push(Array.from({ length: pos.count }, (_, j) => v.fromBufferAttribute(pos, j).applyMatrix4(m).clone()));
    }
  });
  clouds.set(def.id, list);
  return list;
}

/** The box round a list of points, after moving them by matrix m (optional). */
function boxOf(points, m) {
  const box = new Box3(), v = new Vector3();
  for (const p of points) box.expandByPoint(m ? v.copy(p).applyMatrix4(m) : p);
  return box;
}

/** How far two boxes overlap along one axis ('x', 'y' or 'z'); box a lifted by `lift` (along y only). */
const across = (a, b, axis, lift = 0) => Math.min(a.max[axis] + lift, b.max[axis]) - Math.max(a.min[axis] + lift, b.min[axis]);

/** How far box a, lifted by `lift` along y, reaches into box b: the smallest overlap of the three directions. */
const reach = (a, b, lift) => Math.min(across(a, b, 'x'), across(a, b, 'y', lift), across(a, b, 'z'));

const measured = new Map();
/**
 * A part on a socket without a spacer, measured in its own frame (see the top of this file): pairs (every box of its
 * shapes with every box of its parent's), depth (how far it reaches in), need (how far it must be lifted to reach no
 * more than CLEAR into the parent) and bottom (its lowest point: 0 when it sits on the socket). Remembered per parent,
 * socket, child and turn. (Worked out without a running maximum: Node's quick compiler (Maglev, Node 24) sometimes
 * wrote a later part's maximum into an earlier remembered one.)
 * @param {PartDef} parent
 * @param {string} socketId
 * @param {PartDef} child
 * @param {number} turn
 */
export function measure(parent, socketId, child, turn) {
  const key = `${parent.id}.${socketId}<${child.id}@${turn}`;
  if (measured.has(key)) return measured.get(key);
  const toChild = onSocket(parent.sockets.find(s => s.id === socketId), turn).invert();
  const mine = shapesOf(child).map(p => boxOf(p)), theirs = shapesOf(parent).map(p => boxOf(p, toChild));
  const pairs = mine.flatMap(a => theirs.map(b => [a, b]));
  // lifting only moves it along y: a box overlapping another across x and z must rise until it is CLEAR of its top
  const under = pairs.filter(([a, b]) => across(a, b, 'x') > CLEAR && across(a, b, 'z') > CLEAR);
  const fit = {
    pairs, depth: Math.max(0, ...pairs.map(([a, b]) => reach(a, b, 0))),
    need: Math.max(0, ...under.map(([a, b]) => b.max.y - CLEAR - a.min.y)), bottom: Math.min(...mine.map(b => b.min.y)),
  };
  measured.set(key, fit);
  return fit;
}

/**
 * The spacer a part gets on a socket: its height (in whole steps) and the socket's size, or null when the part sits
 * cleanly without one.
 * @param {PartDef} parent
 * @param {Socket} socket
 * @param {PartDef} child
 * @param {number} turn
 * @returns {Spacer | null}
 */
export function spacerOf(parent, socket, child, turn) {
  const { depth, need } = measure(parent, socket.id, child, turn);
  return depth > OVERLAP ? { height: Math.ceil(need * STEPS - EDGE) / STEPS, size: socket.size } : null;
}

/**
 * How a part sits on a socket as it is placed (on its spacer, if it gets one): { depth, lift, spacer }. depth = how far
 * it still reaches into its parent; lift = how far its lowest point is above its seat (the socket, or the spacer's
 * top; below 0: sunk in); spacer = its spacer's height (0 for none).
 * @param {PartDef} parent
 * @param {string} socketId
 * @param {PartDef} child
 * @param {number} turn
 */
export function fitOnSocket(parent, socketId, child, turn) {
  const { pairs, bottom } = measure(parent, socketId, child, turn);
  const spacer = spacerOf(parent, parent.sockets.find(s => s.id === socketId), child, turn)?.height ?? 0;
  return { depth: Math.max(0, ...pairs.map(([a, b]) => reach(a, b, spacer))), lift: bottom, spacer };
}

/** The spacer's column radius. @param {Spacer} spacer */
const radiusOf = spacer => RADIUS[spacer.size] ?? RADIUS.m;

/**
 * The spacer's shapes, standing on the socket (y = 0) up to the part (y = height): a metal hexagon standoff between a
 * round foot flange held by four bolts and a round head flange, with a collar round the middle of a tall one and a
 * cyan light ring round the collar (like the arms' collars). All in the part's metal paint.
 * @param {{ metal: any }} paint
 * @param {Spacer} spacer
 */
function spacerShapes(paint, spacer) {
  const g = new Group(), h = spacer.height, r = radiusOf(spacer), lip = Math.min(0.1, h / 4);
  for (const y of [lip / 2, h - lip / 2]) g.add(at(roundCylinder(r + FLANGE, lip, paint.metal, 0.035, 20), 0, y, 0));   // foot, head
  g.add(at(roundCylinder(r, h - lip, paint.metal, 0.04, 6), 0, h / 2, 0, 0, Math.PI / 6, 0));                            // hexagon column
  if (h >= 0.4) {                                                                                                        // a collar with a light ring
    g.add(at(roundCylinder(r + 0.06, 0.12, paint.metal, 0.04, 20), 0, h / 2, 0));
    g.add(at(cylinder(r + 0.075, 0.03, glow(CYAN, 2), 20), 0, h / 2, 0));
  }
  g.add(bolts([0, 1, 2, 3].map(i => [Math.cos((i + 0.5) * Math.PI / 2) * (r + 0.065), lip, Math.sin((i + 0.5) * Math.PI / 2) * (r + 0.065)]), paint.metal, 0.05));
  return g;
}

/**
 * The spacer's meshes in a look (see lookOf), standing on y = 0 – glued once per size and height.
 * @param {Spacer} spacer
 * @param {{ metal: any }} look
 */
export const spacerLook = (spacer, look) => bakePiece(`spacer:${spacer.size}:${spacer.height}`, paint => spacerShapes(paint, spacer), look);

/**
 * The spacer's physics shape (as a part's collider), standing on y = 0, and its mass.
 * @param {Spacer} spacer
 * @returns {Collider & { mass: number }}
 */
export function spacerShape(spacer) {
  const h = spacer.height;
  return { type: 'cylinder', r: radiusOf(spacer) + FLANGE, h, pos: [0, h / 2, 0], mass: MASS * h };
}
