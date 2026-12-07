// @ts-check
/* ---------------------------------------------------------------
   A championship belt worn by a robot (D-148, src/arena/belts.js):
   a chunky shiny strap in the belt's gem round the robot's body, a
   big round metal plate on its front with a glowing jewel in the
   middle and a rim round it, and a smaller plate on each side. The champion's
   (the last belt of the ladder, gold) has a bigger plate.
   Where it goes, on any robot – a weird one too: round the biggest
   box (or barrel) of the robot's main body – the chassis, the body
   block – at its middle; on a robot whose main body is only its
   brain, round the brain's lower part (under the face); and on one
   with no box at all (balls, capsules) as a sash: a band slanting
   across everything on its main body.
   Made of our shared shapes and materials (src/gfx/shapes.js,
   src/gfx/paint.js) and baked into one mesh per material (three draws
   for the whole belt); it rides in the main body's node, so it moves
   with the robot in the physics, its character's moves and the shows.
   Purely a picture: the physics never knows it is there.
   --------------------------------------------------------------- */
import { Group, Mesh, Shape, ExtrudeGeometry, Box3, Vector3 } from 'three/webgpu';
import { roundCylinder, ring, ball, at, merged, release } from './shapes.js';
import { gem, metal, glow, GEMS } from './paint.js';
import { BELTS } from '../arena/belts.js';

const GAP = 0.06;                          // the strap stands this far off the box it goes round
const STRAP = { t: 0.12, most: 0.62, least: 0.34, share: 0.62 };   // the strap's thickness; its height: a share of the box's, within these
const PLATE = { r: 0.6, champion: 1.22, side: 0.55 };             // the front plate's radius (the champion's this much bigger), the side plates' share of it
const SASH = 0.55;                         // a sash slants this much (radians) round the robot's nose-to-tail line

/**
 * A strap round a rounded rectangle w × d (its inside), h tall and STRAP.t thick, standing on y = 0 … h: a rounded
 * rectangle with a rounded hole, pushed up (a geometry made for this belt alone).
 */
function strapGeometry(w, d, h) {
  const r = Math.min(0.32, w / 2, d / 2), t = STRAP.t;
  /** A rounded rectangle of half sizes (x, z) and corner radius c (three.js turns a hole the right way round itself). */
  const loop = (x, z, c) => {
    const p = new Shape().moveTo(-x + c, -z);
    p.lineTo(x - c, -z); p.absarc(x - c, -z + c, c, -Math.PI / 2, 0, false);
    p.lineTo(x, z - c); p.absarc(x - c, z - c, c, 0, Math.PI / 2, false);
    p.lineTo(-x + c, z); p.absarc(-x + c, z - c, c, Math.PI / 2, Math.PI, false);
    p.lineTo(-x, -z + c); p.absarc(-x + c, -z + c, c, Math.PI, Math.PI * 1.5, false);
    return p;
  };
  const outer = loop(w / 2 + t, d / 2 + t, r + t);
  outer.holes.push(loop(w / 2, d / 2, r));
  const bevel = Math.min(0.035, h / 6);
  const g = new ExtrudeGeometry(outer, { depth: h - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 2, curveSegments: 6 });
  g.rotateX(Math.PI / 2);                  // the shape lay in x–y: now in x–z, pushed down from y = 0
  g.translate(0, h - bevel, 0);
  return g;
}

/**
 * Where a belt goes on a built robot, in its main body's own frame: { middle (Vector3), w, d (the box's sizes across
 * and along), h (its height), sash (true: slant it) }.
 * @param {Built} built
 */
export function beltSpot(built) {
  const body = built.bodies[0], box = new Box3(), all = new Box3(), corner = new Vector3();
  let best = null, bestBrain = null;
  for (const c of body.colliders) {
    const half = c.type === 'box' ? [c.size[0] / 2, c.size[1] / 2, c.size[2] / 2] : [c.r, (c.h ?? 2 * c.r) / 2, c.r];
    box.makeEmpty();
    for (let k = 0; k < 8; k++) box.expandByPoint(corner.set(k & 1 ? half[0] : -half[0], k & 2 ? half[1] : -half[1], k & 4 ? half[2] : -half[2]).applyMatrix4(c.matrix));
    all.union(box);
    if (c.type !== 'box' && c.type !== 'cylinder') continue;
    const size = box.getSize(new Vector3());
    if (size.y < 0.4 || size.x < 0.9 || size.z < 0.9) continue;
    const brain = built.parts.find(p => p.n === c.n)?.def.family === 'brain';
    const spot = { box: box.clone(), area: size.x * size.z };
    if (brain) { if (!bestBrain || spot.area > bestBrain.area) bestBrain = spot; }
    else if (!best || spot.area > best.area) best = spot;
  }
  if (best || bestBrain) {
    const b = (best ?? bestBrain).box, size = b.getSize(new Vector3()), middle = b.getCenter(new Vector3());
    const h = Math.min(STRAP.most, Math.max(STRAP.least, size.y * STRAP.share));
    if (!best) middle.y = b.min.y + h / 2 + 0.05;        // (round a brain: low, under its face)
    return { middle, w: size.x, d: size.z, h, sash: false };
  }
  const size = all.getSize(new Vector3());
  return { middle: all.getCenter(new Vector3()), w: Math.max(size.x, 0.6), d: Math.max(size.z, 0.6), h: STRAP.least, sash: true };
}

/**
 * Put belt `key` (an opponent's id, src/arena/belts.js BELTS) on a built robot: made, baked, and added to its main
 * body's node. Returns { group, dispose() } – dispose takes it off and frees what was made for it.
 * @param {Built} built
 * @param {string} key
 */
export function wearBelt(built, key) {
  const look = BELTS[key], spot = beltSpot(built), champion = key === Object.keys(BELTS).at(-1);
  const strapGem = gem(look.strap), plate = metal(look.plate), jewel = glow(GEMS[look.jewel], 2.5);
  const g = new Group(), h = spot.h, front = spot.d / 2 + GAP + STRAP.t, side = spot.w / 2 + GAP + STRAP.t;
  const strap = at(new Mesh(strapGeometry(spot.w + 2 * GAP, spot.d + 2 * GAP, h), strapGem), 0, -h / 2, 0);
  g.add(strap);
  // the front plate: a round shield standing out of the strap, a rim round it and a jewel in its middle
  const r = Math.min(PLATE.r * (champion ? PLATE.champion : 1), spot.w * 0.42);
  g.add(at(roundCylinder(r, 0.14, plate, 0.05, 28), 0, 0, front + 0.05, Math.PI / 2, 0, 0));
  g.add(at(ring(r * 0.8, 0.06, plate, 40), 0, 0, front + 0.13, Math.PI / 2, 0, 0));
  g.add(at(ball(r * 0.34, jewel, 20), 0, 0, front + 0.12));
  // a smaller plate on each side, with a small jewel
  for (const s of [-1, 1]) {
    const rs = Math.min(r * PLATE.side, spot.d * 0.3);
    g.add(at(roundCylinder(rs, 0.1, plate, 0.04, 20), s * (side + 0.03), 0, 0, 0, 0, Math.PI / 2));
    g.add(at(ball(rs * 0.4, jewel, 14), s * (side + 0.1), 0, 0));
  }
  const belt = merged(g, false);                         // (no shadow of its own: cheaper on the old iPad, and too thin to show)
  belt.traverse(o => { if (/** @type {Mesh} */ (o).isMesh) o.userData.own = true; });   // (made for this robot alone: freed with it, src/parts/build.js disposeRobot)
  belt.position.copy(spot.middle);
  if (spot.sash) belt.rotation.z = SASH;
  built.bodies[0].node.add(belt);
  strap.geometry.dispose();                              // (baked into the belt: the strap's own shape is no longer needed)
  return {
    group: belt,
    /** Take the belt off the robot and free what was made for it. */
    dispose() {
      belt.removeFromParent();
      release(belt);
      belt.traverse(o => { if (/** @type {Mesh} */ (o).isMesh) /** @type {Mesh} */ (o).geometry.dispose(); });
    },
  };
}
