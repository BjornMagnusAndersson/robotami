// @ts-check
/* ---------------------------------------------------------------
   The gantry and Hannes's two helper arms: industrial robot arms
   hanging from a rail on a steel portal over the assembly pad. They
   wait in a "ready" pose, one on each side behind the robot, tools
   poised above its shoulders, and breathe a little (they hold still
   when reduced motion is on). When a part is added they swing in:
   guide() sends an arm's tool to a point (see scenes/assembly.js).

   Each arm is a chain of joints (bones), named so later code can move
   them:  carriage  slides along the rail (position.x)
          turret    turns the whole arm around (rotation.y)
          shoulder  lifts the upper arm (rotation.x)
          elbow     bends the forearm (rotation.x)
          wrist     tilts the tool (rotation.x)
          tool      turns the tool: arm 0's three-finger hand,
                    arm 1's screwdriver bit (rotation.y)
   With every angle at 0 an arm hangs straight down, facing +z (the
   robot). reach() works out the angles that put a tool's tip on a
   point, so a pose is just "where the tip should be".
   Both arms are drawn as a few skinned meshes, one per material, so
   they cost only a handful of draw calls; the portal never moves and
   is baked with the room.
   --------------------------------------------------------------- */
import { Group, Bone } from 'three/webgpu';
import { roundBox, cylinder, rod, ball, bolts, at } from '../gfx/shapes.js';
import { gem, metal } from '../gfx/paint.js';
import { hazard, beacon, cyan, AMBER } from '../gfx/holo.js';
import { screenSheet } from './bay-props.js';
import { bakeSkinned } from '../gfx/merge.js';

const RAIL = { y: 16, z: -7.5, x0: -15, x1: 15 };          // underside of the rail, its depth and its ends
const PILLAR_X = 16.4;                                      // the portal's legs stand at x = ±PILLAR_X
const QUARTER = Math.PI / 2;
// joint to joint (units): long enough that a tool reaches the turntable's edge, so the arms work on the lowest parts too
const LINK = { turret: 1.1, shoulder: 1.6, upper: 7.2, fore: 6.2, wrist: 0.9, tip: 2.2 };
const CARRIAGE_X = [-9, 9];                                // where each carriage waits on the rail
const BESIDE = 2.2;                                         // a working arm's carriage stands this far to the side of its target

/**
 * The ready pose: where each tool's tip waits (world [x, y, z]) and how far the tool leans towards the robot
 * (radians). Behind the robot and above its shoulders, so the camera always sees the robot past them.
 */
const READY = [
  { tip: [-5, 6.3, -3], lean: 0.65 },
  { tip: [5, 6.3, -3], lean: 0.65 },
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

/** Arm 1's tool: motor, a glowing ring, chrome collar and a hex screwdriver bit (its tip LINK.tip below the joint). */
function screwdriver(paint) {
  return [at(cylinder(0.42, 1.1, paint, 32), 0, -0.55, 0), at(cylinder(0.45, 0.1, cyan(true), 32), 0, -0.2, 0),
    at(cylinder(0.28, 0.3, metal('chrome'), 24), 0, -1.25, 0), at(cylinder(0.13, 0.8, metal('chrome'), 6), 0, -1.8, 0)];
}

/** Arm 0's tool: a round palm with a glowing ring and three jointed fingers, half open, ready to take a part. */
function hand(paint) {
  const dark = metal('gunmetal'), chrome = metal('chrome'), parts = [];
  parts.push(at(cylinder(0.62, 0.55, paint, 32), 0, -0.35, 0), at(cylinder(0.64, 0.1, cyan(true), 32), 0, -0.1, 0));
  parts.push(at(cylinder(0.4, 0.25, dark, 24), 0, -0.72, 0));
  for (let i = 0; i < 3; i++) {
    const finger = new Group();
    finger.rotation.y = (i * Math.PI * 2) / 3;
    const knuckle = at(new Group(), 0, -0.75, 0.42, 0.45);              // the finger leans out from the palm …
    knuckle.add(at(ball(0.17, chrome, 16), 0, 0, 0), at(box(0.26, 0.85, 0.3, dark, 0.1), 0, -0.42, 0));
    const tipJoint = at(new Group(), 0, -0.85, 0, -0.75);                // … and its tip curls back in
    tipJoint.add(at(ball(0.14, chrome, 16), 0, 0, 0), at(box(0.22, 0.6, 0.26, paint, 0.1), 0, -0.3, 0));
    knuckle.add(tipJoint);
    finger.add(knuckle);
    parts.push(finger);
  }
  return parts;
}

/**
 * One arm, hanging straight down from a carriage at x on the rail. n = 0 / 1 (part of the joint names; arm 0 has
 * the hand, arm 1 the screwdriver). Returns its joints { carriage, turret, shoulder, elbow, wrist, tool }.
 */
function arm(x, n) {
  const paint = gem('topaz'), dark = metal('gunmetal'), chrome = metal('chrome'), light = cyan(true);
  const carriage = joint(`arm${n}.carriage`, 0), turret = joint(`arm${n}.turret`, LINK.turret), shoulder = joint(`arm${n}.shoulder`, LINK.shoulder);
  const elbow = joint(`arm${n}.elbow`, LINK.upper), wrist = joint(`arm${n}.wrist`, LINK.fore), tool = joint(`arm${n}.tool`, LINK.wrist);
  carriage.position.set(x, RAIL.y, RAIL.z);
  carriage.add(turret); turret.add(shoulder); shoulder.add(elbow); elbow.add(wrist); wrist.add(tool);

  // carriage: a block hugging the rail, rollers, side plates, status lights, and the cable chain's loop up into its tray
  carriage.add(at(box(2.6, 1.0, 2.0, paint, 0.3), 0, -0.5, 0));
  for (const s of [-1, 1]) carriage.add(at(box(2.8, 1.3, 0.22, dark, 0.08), 0, -0.25, s * 1.1));
  for (const sx of [-0.85, 0.85]) for (const s of [-1, 1]) carriage.add(at(cylinder(0.3, 0.25, chrome, 20), sx, 0.15, s * 0.62, QUARTER));
  carriage.add(at(box(0.5, 0.22, 0.1, light, 0.05), 0.7, -0.6, 1.22), at(box(0.22, 0.22, 0.1, beacon(AMBER), 0.05), -0.1, -0.6, 1.22));
  carriage.add(bolts([-1.1, -0.4, 0.4, 1.1].map(bx => [bx, -0.45, 1.22, 'z']), chrome, 0.11));
  const side = -Math.sign(x);                                        // the chain runs off towards the middle of the rail
  for (let i = 0; i <= 8; i++) {                                     // a half loop of chain links from the carriage up to the tray
    const a = (i / 8) * Math.PI;
    carriage.add(at(box(0.42, 0.3, 0.7, gem('onyx'), 0.08), side * (0.75 - Math.cos(a) * 0.75), 0.5 + Math.sin(a) * 0.75 + (i / 8) * 1.1, 1.0, 0, 0, side * (a - QUARTER)));
  }
  // turret: a turning ring with a light round it, and a fork that holds the shoulder
  turret.add(at(cylinder(1.0, 0.4, dark, 40), 0, 0.85, 0), at(cylinder(1.04, 0.1, light, 40), 0, 0.7, 0), at(box(2.3, 0.45, 1.6, paint, 0.18), 0, 0.45, 0));
  for (const s of [-1, 1]) turret.add(at(box(0.42, 2.0, 1.6, paint, 0.18), s * 0.98, -0.65, 0));
  // upper arm: shoulder hub, a chunky link with a dark panel, a light seam and bolts, a hose down the back
  const up = LINK.upper, fore = LINK.fore;
  shoulder.add(...hub(0.75, 1.5), at(box(1.1, up - 0.6, 1.25, paint, 0.4), 0, -up / 2, 0), at(box(0.55, up - 2.6, 0.1, dark, 0.05), 0, -up / 2, 0.63));
  shoulder.add(at(box(0.1, up - 3, 0.08, light, 0.03), 0, -up / 2, 0.68));
  shoulder.add(bolts([[-0.3, -1.0], [0.3, -1.0], [-0.3, 1 - up], [0.3, 1 - up]].map(([bx, by]) => [bx, by, 0.64, 'z']), chrome, 0.1));
  shoulder.add(rod([0, -0.7, -0.75], [0, 0.7 - up, -0.75], 0.13, dark));
  // forearm: elbow hub, a slimmer link with a light seam
  elbow.add(...hub(0.62, 1.4), at(box(0.9, fore - 0.6, 1.0, paint, 0.35), 0, -fore / 2, 0), at(box(0.08, fore - 2.4, 0.08, light, 0.03), 0, -fore / 2, 0.52));
  // wrist: hub and a motor housing; then the tool
  wrist.add(...hub(0.48, 1.1), at(cylinder(0.55, 0.3, dark, 32), 0, -0.65, 0));
  tool.add(...(n === 0 ? hand(paint) : screwdriver(paint)));
  return { carriage, turret, shoulder, elbow, wrist, tool };
}

/**
 * The portal the arms hang from (it never moves, so shop.js bakes it with the room): two legs with hazard-striped
 * feet, light strips, beacons and a status screen each; the I-beam rail between them, and the cable tray on top with
 * its drag chain. floorY = the height of the floor.
 */
function portal(floorY) {
  const g = new Group(), dark = metal('gunmetal'), steel = metal('steel'), topaz = gem('topaz'), top = RAIL.y + 1.6;
  const len = PILLAR_X * 2 + 2.2;
  // the beam: an I-beam with the rail under it and topaz end blocks
  g.add(at(box(len, 0.2, 1.3, steel, 0.06), 0, RAIL.y + 0.1, RAIL.z), at(box(len, 0.95, 0.3, dark, 0.06), 0, RAIL.y + 0.65, RAIL.z));
  g.add(at(box(len, 0.2, 1.3, dark, 0.06), 0, RAIL.y + 1.2, RAIL.z));
  for (const x of [RAIL.x0, RAIL.x1]) g.add(at(box(0.6, 1.4, 1.6, topaz, 0.2), x, RAIL.y + 0.3, RAIL.z));
  // the cable tray along the front of the beam, with the drag chain lying in it
  g.add(at(box(len - 4, 0.14, 1.0, dark, 0.04), 0, top, RAIL.z + 1.0));
  for (const s of [-1, 1]) g.add(at(box(len - 4, 0.45, 0.1, steel, 0.03), 0, top + 0.2, RAIL.z + 1.0 + s * 0.48));
  for (let x = -13.6; x <= 13.6; x += 0.46) g.add(at(box(0.4, 0.3, 0.7, gem('onyx'), 0.08), x, top + 0.24, RAIL.z + 1.0));
  // the legs
  for (const s of [-1, 1]) {
    const x = s * PILLAR_X, h = top - floorY, inner = x - s * 1.12;
    g.add(at(box(2.2, h, 2.2, dark, 0.2), x, floorY + h / 2, RAIL.z), at(box(2.6, 0.8, 2.6, topaz, 0.2), x, top, RAIL.z));
    g.add(at(box(3.6, 0.5, 3.6, steel, 0.12), x, floorY + 0.25, RAIL.z), at(box(2.3, 2.6, 2.3, hazard(), 0.12), x, floorY + 1.8, RAIL.z));
    g.add(bolts([[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]].map(([bx, bz]) => [x + bx, floorY + 0.55, RAIL.z + bz, 'y']), metal('chrome'), 0.16));
    g.add(at(box(0.1, h - 6, 0.36, cyan(), 0.04), inner, floorY + 3.5 + (h - 6) / 2, RAIL.z));
    g.add(at(ball(0.42, beacon(AMBER), 24), x, top + 0.6, RAIL.z));
    g.add(at(screenSheet(1.7, 4), x, floorY + 8.6, RAIL.z + 1.12), at(box(1.9, 1.15, 0.12, dark, 0.04), x, floorY + 8.6, RAIL.z + 1.08));
  }
  return g;
}

/**
 * The angles that put an arm's tool tip on `tip` (world [x, y, z]), leaning `lean` radians towards the robot, for an
 * arm whose carriage is at x = carriageX. The elbow stays up (the classic pose of a factory arm).
 * Returns { turret, shoulder, elbow, wrist } (radians); out-of-reach points get the nearest the arm can do.
 */
export function reach(carriageX, tip, lean) {
  const shoulderY = RAIL.y - LINK.turret - LINK.shoulder, toolLen = LINK.wrist + LINK.tip;
  const dx = tip[0] - carriageX, dz = tip[2] - RAIL.z;
  const ahead = Math.hypot(dx, dz), down = shoulderY - tip[1];                       // the tip, seen from the shoulder
  const wf = ahead - toolLen * Math.sin(lean), wd = down - toolLen * Math.cos(lean);   // where the wrist must be
  const d = Math.hypot(wf, wd), towards = Math.atan2(wf, wd);
  const bend = Math.acos(Math.min(1, Math.max(-1, (LINK.upper ** 2 + d * d - LINK.fore ** 2) / (2 * LINK.upper * d))));
  const upper = towards + bend;                                                     // angles from straight down, forward +
  const fore = Math.atan2(wf - LINK.upper * Math.sin(upper), wd - LINK.upper * Math.cos(upper));
  return { turret: Math.atan2(dx, dz), shoulder: -upper, elbow: upper - fore, wrist: fore - lean };
}

/**
 * Build the portal and both arms in their ready pose. floorY = the floor's height. Returns { gantry: Group (static,
 * to bake with the room), arms: Group (add to the scene), update(t, calm), guide(n, target, lean, turn, k) }.
 */
export function helperArms(floorY) {
  const root = new Group();
  const joints = CARRIAGE_X.map((x, n) => arm(x, n));
  for (const j of joints) root.add(j.carriage);
  const bones = joints.flatMap(j => [j.carriage, j.turret, j.shoulder, j.elbow, j.wrist, j.tool]);
  root.add(...bakeSkinned(root, bones));
  // where each arm rests right now (the ready pose with its slow drift): its tool tip, lean and tool turn
  const rest = CARRIAGE_X.map(() => ({ tip: [0, 0, 0], lean: 0, turn: 0 }));
  const tip = [0, 0, 0];

  /** Put arm n's carriage at x on the rail and its tool tip on `to` (world [x, y, z]), leaning `lean`, the tool turned `turn`. */
  function put(n, x, to, lean, turn) {
    const j = joints[n], a = reach(x, to, lean);
    j.carriage.position.x = x;
    j.turret.rotation.y = a.turret;
    j.shoulder.rotation.x = a.shoulder;
    j.elbow.rotation.x = a.elbow;
    j.wrist.rotation.x = a.wrist;
    j.tool.rotation.y = turn;
  }

  /** Put both arms in the ready pose, their tips drifting in small slow loops (sway 0 = exactly ready). */
  function pose(sway, t) {
    rest.forEach((r, n) => {
      const ready = READY[n], phase = n * 2.1;
      r.tip[0] = ready.tip[0] + Math.sin(t * 0.41 + phase) * 0.35 * sway;
      r.tip[1] = ready.tip[1] + Math.sin(t * 0.53 + phase + 1) * 0.3 * sway;
      r.tip[2] = ready.tip[2] + Math.cos(t * 0.37 + phase) * 0.3 * sway;
      r.lean = ready.lean + Math.sin(t * 0.47 + phase) * 0.06 * sway;
      r.turn = n === 0 ? Math.sin(t * 0.3) * 0.4 * sway : t * 0.6 * sway;
      put(n, CARRIAGE_X[n], r.tip, r.lean, r.turn);
    });
  }
  pose(0, 0);

  return {
    gantry: portal(floorY), arms: root,
    /** Gentle idle; when calm (reduced motion) the arms hold still in their ready pose. t = seconds. */
    update(t, calm) { pose(calm ? 0 : 1, t); },
    /**
     * Send arm n to work (call after update(), every frame it works): its tool tip goes k of the way (0 = resting …
     * 1 = there) from where it rests to `target` (world [x, y, z]), leaning `lean`, its tool turned `turn` radians
     * more; the carriage slides along the rail to stand beside the target (arm 0 on its left, arm 1 on its right).
     */
    guide(n, target, lean, turn, k) {
      const r = rest[n], beside = Math.min(RAIL.x1 - 2, Math.max(RAIL.x0 + 2, target[0] + (n === 0 ? -BESIDE : BESIDE)));
      for (let i = 0; i < 3; i++) tip[i] = r.tip[i] + (target[i] - r.tip[i]) * k;
      put(n, CARRIAGE_X[n] + (beside - CARRIAGE_X[n]) * k, tip, r.lean + (lean - r.lean) * k, r.turn + turn);
    },
  };
}
