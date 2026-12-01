/* ---------------------------------------------------------------
   The two helper arms: industrial robot arms hanging from a rail under
   the ceiling, along the back of the shop. From M2 they swing in and
   tighten the bolts when a part is dropped on the robot; for now they
   are parked, folded up out of the way on either side, and sway a
   little (not when calm).

   Each arm is a chain of joints (bones), named so later code can move
   them:  carriage  slides along the rail (position.x)
          turret    turns the whole arm around (rotation.y)
          shoulder  lifts the upper arm (rotation.x)
          elbow     bends the forearm (rotation.x)
          wrist     tilts the tool (rotation.x)
          tool      spins the screwdriver bit (rotation.y)
   With every angle at 0 an arm hangs straight down, facing +z (the
   robot). Both arms are drawn as a few skinned meshes, one per
   material, so they cost only a handful of draw calls.
   --------------------------------------------------------------- */
import { Group, Bone } from 'three/webgpu';
import { roundBox, cylinder, rod, bolts, at } from '../gfx/shapes.js';
import { gem, metal, glow } from '../gfx/paint.js';
import { bakeSkinned } from '../gfx/merge.js';

const RAIL = { y: 19.0, z: -5.2, x0: -16, x1: 21 };       // underside of the rail, its depth and its ends
const QUARTER = Math.PI / 2;

/** Parked poses: arm 0 on the left folds out to the left, arm 1 on the right folds out to the right. */
const PARK = [
  { x: -9, turret: -QUARTER, shoulder: -1.45, elbow: 2.45, wrist: -1.0 },
  { x: 11, turret: QUARTER, shoulder: -1.45, elbow: 2.45, wrist: -1.0 },
];

/** A rounded box for the arms (2 bevel segments: they are seen from a distance). */
const box = (w, h, d, material, bevel) => roundBox(w, h, d, material, bevel, 2);

/** A joint: a named bone sitting `drop` units below its parent joint. */
function joint(name, drop) {
  const b = new Bone();
  b.name = name;
  b.position.y = -drop;
  return b;
}

/** A hub across the joint (axis along x) with chrome caps sticking out both sides. */
function hub(r, w) {
  return [at(cylinder(r, w, metal('gunmetal'), 32), 0, 0, 0, 0, 0, QUARTER), at(cylinder(r * 0.6, w + 0.3, metal('chrome'), 24), 0, 0, 0, 0, 0, QUARTER)];
}

/**
 * One arm, hanging straight down from a carriage at x on the rail. n = 0 / 1 (part of the joint names).
 * Returns { joints: { carriage, turret, shoulder, elbow, wrist, tool } } with the shapes already on the joints.
 */
function arm(x, n) {
  const paint = gem('topaz'), dark = metal('gunmetal'), chrome = metal('chrome');
  const carriage = joint(`arm${n}.carriage`, 0), turret = joint(`arm${n}.turret`, 1.1), shoulder = joint(`arm${n}.shoulder`, 1.6);
  const elbow = joint(`arm${n}.elbow`, 6.0), wrist = joint(`arm${n}.wrist`, 5.0), tool = joint(`arm${n}.tool`, 0.9);
  carriage.position.set(x, RAIL.y, RAIL.z);
  carriage.add(turret); turret.add(shoulder); shoulder.add(elbow); elbow.add(wrist); wrist.add(tool);

  // carriage: a block hugging the rail, rollers, side plates, a status light
  carriage.add(at(box(2.6, 1.0, 2.0, paint, 0.3), 0, -0.5, 0));
  for (const s of [-1, 1]) carriage.add(at(box(2.8, 1.3, 0.22, dark, 0.08), 0, -0.25, s * 1.1));
  for (const sx of [-0.85, 0.85]) for (const s of [-1, 1]) carriage.add(at(cylinder(0.3, 0.25, chrome, 20), sx, 0.15, s * 0.62, QUARTER));
  carriage.add(at(box(0.5, 0.22, 0.1, glow(0x3fd8ff, 2.5), 0.05), 0.7, -0.6, 1.0));
  carriage.add(bolts([-1.1, -0.4, 0.4, 1.1].map(bx => [bx, -0.45, 1.22, 'z']), chrome, 0.11));
  // turret: a turning ring under the carriage and a fork that holds the shoulder
  turret.add(at(cylinder(1.0, 0.4, dark, 40), 0, 0.85, 0), at(box(2.3, 0.45, 1.6, paint, 0.18), 0, 0.45, 0));
  for (const s of [-1, 1]) turret.add(at(box(0.42, 2.0, 1.6, paint, 0.18), s * 0.98, -0.65, 0));
  // upper arm: shoulder hub, a chunky link with a dark panel and bolts, a hose down the back
  shoulder.add(...hub(0.75, 1.5), at(box(1.1, 5.4, 1.25, paint, 0.4), 0, -3.0, 0), at(box(0.55, 3.4, 0.1, dark, 0.05), 0, -3.0, 0.63));
  shoulder.add(bolts([[-0.3, -1.0], [0.3, -1.0], [-0.3, -5.0], [0.3, -5.0]].map(([bx, by]) => [bx, by, 0.64, 'z']), chrome, 0.1));
  shoulder.add(rod([0, -0.7, -0.75], [0, -5.3, -0.75], 0.13, dark));
  // forearm: elbow hub and a slimmer link
  elbow.add(...hub(0.62, 1.4), at(box(0.9, 4.4, 1.0, paint, 0.35), 0, -2.5, 0));
  // wrist and the screwdriver tool: motor, a glowing ring, chrome collar, hex bit
  wrist.add(...hub(0.48, 1.1), at(cylinder(0.55, 0.3, dark, 32), 0, -0.65, 0));
  tool.add(at(cylinder(0.42, 1.1, paint, 32), 0, -0.55, 0), at(cylinder(0.45, 0.1, glow(0x3fd8ff, 2.5), 32), 0, -0.2, 0));
  tool.add(at(cylinder(0.28, 0.3, chrome, 24), 0, -1.25, 0), at(cylinder(0.13, 0.8, chrome, 6), 0, -1.8, 0));
  return { carriage, turret, shoulder, elbow, wrist, tool };
}

/** The rail under the ceiling (it never moves, so shop.js bakes it with the room): an I-beam, hangers, end stops. */
function rail() {
  const g = new Group(), len = RAIL.x1 - RAIL.x0, mid = (RAIL.x0 + RAIL.x1) / 2, dark = metal('gunmetal');
  g.add(at(box(len, 0.2, 1.3, metal('steel'), 0.06), mid, RAIL.y + 0.1, RAIL.z), at(box(len, 0.75, 0.3, dark, 0.06), mid, RAIL.y + 0.55, RAIL.z));
  g.add(at(box(len, 0.15, 1.1, dark, 0.05), mid, RAIL.y + 0.95, RAIL.z));
  for (let x = RAIL.x0 + 2; x < RAIL.x1; x += 7) g.add(at(box(0.5, 0.5, 2.0, dark, 0.1), x, RAIL.y + 1.15, RAIL.z));
  for (const x of [RAIL.x0, RAIL.x1]) g.add(at(box(0.6, 1.4, 1.6, gem('topaz'), 0.2), x, RAIL.y + 0.3, RAIL.z));
  return g;
}

/**
 * Build the rail and both arms, parked. Returns { rail: Group (static, to bake with the room),
 * arms: Group (add to the scene), joints: [arm 0 joints, arm 1 joints], update(t, calm) for the idle sway }.
 */
export function helperArms() {
  const root = new Group();
  const joints = PARK.map((p, n) => arm(p.x, n));
  for (const j of joints) root.add(j.carriage);
  root.traverse(o => { o.castShadow = false; });              // high up and out of the sun: no shadows needed
  const bones = joints.flatMap(j => [j.carriage, j.turret, j.shoulder, j.elbow, j.wrist, j.tool]);
  root.add(...bakeSkinned(root, bones));

  /** Put both arms in their parked pose, plus a small sway (0 = exactly parked). */
  function pose(sway, t) {
    joints.forEach((j, n) => {
      const p = PARK[n], phase = n * 2.1;
      j.turret.rotation.y = p.turret + Math.sin(t * 0.35 + phase) * 0.08 * sway;
      j.shoulder.rotation.x = p.shoulder + Math.sin(t * 0.27 + phase) * 0.05 * sway;
      j.elbow.rotation.x = p.elbow + Math.sin(t * 0.31 + phase + 1) * 0.07 * sway;
      j.wrist.rotation.x = p.wrist - Math.sin(t * 0.31 + phase + 1) * 0.05 * sway;
      j.tool.rotation.y = t * 0.6 * sway;
    });
  }
  pose(0, 0);

  return {
    rail: rail(), arms: root, joints,
    /** Gentle idle sway; when calm (reduced motion) the arms hold still in their parked pose. t = seconds. */
    update(t, calm) { pose(calm ? 0 : 1, t); },
  };
}
