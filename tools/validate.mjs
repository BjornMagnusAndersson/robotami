/* The part validator: automatic sanity checks so parts don't sink into parts, float, stick out, or move wrong
   (DESIGN.md "Automatic sanity checks"). Every check returns a list of plain-English findings; empty = fine.
   tools/test/validate.test.mjs runs them on every part in the catalogue, so `npm test` fails on a bad part.

   The part standard they check (PARTS.md): origin = where the part attaches, +Y away from its parent;
   size [w, h, d] = the box x ∈ ±w/2, y ∈ [0, h], z ∈ ±d/2 that holds the whole part with its moving pieces at rest. */
import { Box3, Euler, Matrix4, Quaternion, Raycaster, Vector3 } from 'three/webgpu';
import { lookOf, buildRobot } from '../src/parts/build.js';
import { createWorld, STEP } from '../src/sim/world.js';
import { addRobot, reachBelow } from '../src/sim/robot.js';
import { wireRoutes, curvePoints, insideRobot, PORT_ZONE, MAX_POINTS, SPAN_SAMPLES } from '../src/parts/wires.js';

export const TOL = 0.05;             // how close counts as touching (units: 1 = 10 cm)
const COLLIDER_TOL = 0.3;            // colliders may be this much smaller or bigger than the mesh, per side

/** The part's meshes at rest, in its own space. */
function meshOf(def) {
  const mesh = def.build(lookOf(def.paint));
  mesh.updateMatrixWorld(true);
  return mesh;
}

/** "x 1.23" style text for a vector, for findings. */
const show = v => v.toArray().map(n => n.toFixed(2)).join(', ');

/** Fit and size: nothing below y = 0 (sinks into the parent), touches y = 0 (doesn't float), fits the size box. */
export function fitFindings(def) {
  const box = new Box3().setFromObject(meshOf(def), true), out = [];
  if (box.min.y < -TOL) out.push(`${def.id}: goes ${(-box.min.y).toFixed(2)} below its socket (sinks into the parent)`);
  if (box.min.y > TOL) out.push(`${def.id}: floats ${box.min.y.toFixed(2)} above its socket`);
  const [w, h, d] = def.size;
  const room = new Box3(new Vector3(-w / 2, 0, -d / 2), new Vector3(w / 2, h, d / 2)).expandByScalar(TOL);
  if (!room.containsBox(box)) out.push(`${def.id}: mesh (${show(box.min)} → ${show(box.max)}) sticks out of its size [${def.size}]`);
  return out;
}

/** Sockets: each lies on the visible surface and its normal points out (nothing of the part right in front of it). */
export function socketFindings(def) {
  const mesh = meshOf(def), ray = new Raycaster(), out = [];
  for (const s of def.sockets) {
    const pos = new Vector3(...s.pos), normal = new Vector3(...s.normal);
    ray.set(pos.clone().addScaledVector(normal, 0.5), normal.clone().negate());
    ray.far = 1;
    const hit = ray.intersectObject(mesh, true)[0];
    if (!hit) out.push(`${def.id} socket ${s.id}: no surface under it (floats in the air or points inward)`);
    else if (Math.abs(hit.distance - 0.5) > TOL) out.push(`${def.id} socket ${s.id}: ${(hit.distance - 0.5).toFixed(2)} away from the surface`);
    ray.set(pos.clone().addScaledVector(normal, TOL), normal);
    ray.far = 0.6;
    if (ray.intersectObject(mesh, true).length) out.push(`${def.id} socket ${s.id}: the part itself is in front of it (normal points inward?)`);
  }
  return out;
}

/** The bounding box of one collider shape placed by matrix m. */
function shapeBox(s, m) {
  const half = s.type === 'box' ? new Vector3(...s.size).multiplyScalar(0.5)
    : s.type === 'ball' ? new Vector3(s.r, s.r, s.r)
      : new Vector3(s.r, s.h / 2 + (s.type === 'capsule' ? s.r : 0), s.r);
  return new Box3(half.clone().negate(), half).applyMatrix4(m);
}

/** The matrix of a shape's pos and rot. */
const placeOf = s => new Matrix4().compose(new Vector3(...(s.pos || [0, 0, 0])), new Quaternion().setFromEuler(new Euler(...(s.rot || [0, 0, 0]))), new Vector3(1, 1, 1));

/** Colliders: together they cover about the same box as the mesh (so the part bumps where it looks solid). */
export function colliderFindings(def) {
  const mesh = new Box3().setFromObject(meshOf(def), true), shapes = new Box3();
  for (const s of def.collider) shapes.union(shapeBox(s, placeOf(s)));
  for (const link of Object.values(def.links)) {
    const pivot = new Matrix4().makeTranslation(...link.pos);
    for (const s of link.collider) shapes.union(shapeBox(s, pivot.clone().multiply(placeOf(s))));
  }
  const gap = Math.max(...['x', 'y', 'z'].flatMap(a => [Math.abs(mesh.min[a] - shapes.min[a]), Math.abs(mesh.max[a] - shapes.max[a])]));
  return gap > COLLIDER_TOL ? [`${def.id}: colliders (${show(shapes.min)} → ${show(shapes.max)}) don't match the mesh (${show(mesh.min)} → ${show(mesh.max)})`] : [];
}

/** How far a link has turned about its axis against the main body, in radians. */
function turned(bot, key, axis) {
  const m = bot.main.rotation(), l = bot.body(key).rotation();
  const rel = new Quaternion(m.x, m.y, m.z, m.w).invert().multiply(new Quaternion(l.x, l.y, l.z, l.w));
  if (rel.w < 0) rel.set(-rel.x, -rel.y, -rel.z, -rel.w);       // the same turn, written the short way round
  return 2 * Math.atan2(rel.x * axis.x + rel.y * axis.y + rel.z * axis.z, rel.w);
}

/**
 * Motion, in headless physics with the part held still (its fixed piece pinned in the air): wheels spin when driven,
 * spinners spin with power, servos reach an angle, claw fingers reach both limits, and nothing goes wild.
 */
export async function motionFindings(def) {
  const links = Object.entries(def.links);
  if (!links.length) return [];
  const w = await createWorld(), out = [];
  const bot = addRobot(w, buildRobot({ id: 't', parts: [{ n: 1, part: def.id }] }, () => {}), { pos: [0, 20, 0] });
  bot.main.setBodyType(w.RAPIER.RigidBodyType.Fixed, true);
  /** Run `seconds` of physics. */
  const run = seconds => { for (let i = 0; i < seconds / STEP; i++) w.step(); };
  for (const [name, link] of links) {
    const key = `1:${name}`, axis = new Vector3(...link.axis);
    if (link.joint === 'motor' || link.joint === 'spin') {
      if (link.joint === 'motor') bot.drive(1, 0);           // a spinner spins by itself: it has power
      run(0.5);
      const v = bot.body(key).angvel(), spin = Math.abs(v.x * axis.x + v.y * axis.y + v.z * axis.z);
      if (spin < 1) out.push(`${def.id} ${name}: it doesn't spin ${link.joint === 'motor' ? 'when driven' : 'with power'} (${spin.toFixed(2)} rad/s)`);
      bot.drive(0, 0);
      continue;
    }
    const [lo, hi] = link.limits || [-1, 1];
    for (const target of link.joint === 'finger' ? [lo, hi] : [Math.max(lo, -0.8), Math.min(hi, 0.8)]) {
      bot.aim(key, target); run(1);
      const got = turned(bot, key, axis);
      if (Math.abs(got - target) > 0.1) out.push(`${def.id} ${name}: aimed at ${target.toFixed(2)} rad but reached ${got.toFixed(2)}`);
    }
  }
  if (bot.isWild()) out.push(`${def.id}: the physics went wild`);
  w.dispose();
  return out;
}

/**
 * A whole robot that should drive (a ready car, or a body on loose wheels): it rests on its wheels (where it was put
 * down: a body on loose wheels stands as high as they reach below it), drives forward ≥ 15 units in 2 s without
 * turning more than 0.15 rad, and turns on the spot both ways.
 */
export async function driveFindings(data) {
  const out = [];
  /** Drive for `seconds` after settling; returns where the main body ended up and how far it turned. */
  const trip = async (forward, turn, seconds) => {
    const w = await createWorld();
    w.addFloor(400, 400);
    const built = buildRobot(data, () => {});
    const bot = addRobot(w, built, { pos: [0, 0.05, 0] });
    for (let i = 0; i < 0.5 / STEP; i++) w.step();
    const rest = bot.main.translation().y - reachBelow(built);
    bot.drive(forward, turn);
    for (let i = 0; i < seconds / STEP; i++) w.step();
    const p = bot.main.translation(), r = bot.main.rotation();
    const yaw = new Euler().setFromQuaternion(new Quaternion(r.x, r.y, r.z, r.w), 'YXZ').y;
    const wild = bot.isWild();
    w.dispose();
    return { rest, p, yaw, wild };
  };
  const ahead = await trip(1, 0, 2);
  if (Math.abs(ahead.rest) > 0.15) out.push(`rests at y ${ahead.rest.toFixed(2)} instead of on its wheels`);
  if (ahead.p.z < 15) out.push(`drove only ${ahead.p.z.toFixed(1)} units forward in 2 s`);
  if (Math.abs(ahead.yaw) > 0.15) out.push(`turned ${ahead.yaw.toFixed(2)} rad while driving straight`);
  const left = await trip(0, 1, 1), right = await trip(0, -1, 1);
  if (left.yaw < 0.5) out.push(`turn left only reached ${left.yaw.toFixed(2)} rad in 1 s`);
  if (right.yaw > -0.5) out.push(`turn right only reached ${right.yaw.toFixed(2)} rad in 1 s`);
  if (ahead.wild || left.wild || right.wild) out.push('the physics went wild');
  return out;
}

/**
 * Cables (a built robot, from buildRobot): every wire's cable curve stays outside the robot's body (its collider
 * shapes, with a little room for the cable's thickness), except right at the two ports where it plugs in. A cable
 * that only runs into the robot straight on from a port (a part covers the port, so no route can help) says so:
 * "next to its port".
 */
export function cableFindings(built) {
  const out = [], samples = Array.from({ length: (MAX_POINTS - 1) * SPAN_SAMPLES + 1 }, () => new Vector3());
  for (const route of wireRoutes(built)) {
    for (const seg of route.segments) {
      // each curve point: at a port, inside the robot or out in the open
      const points = samples.slice(0, curvePoints(seg.points, samples));
      const where = points.map(p => (Math.min(p.distanceTo(route.source.pos), p.distanceTo(route.plug.pos)) < PORT_ZONE ? 'port' : insideRobot(built, p, 0.1) ? 'in' : 'out'));
      /** True when curve point i is inside, on a stretch that doesn't run on from a port. */
      const astray = i => {
        let a = i, b = i;
        while (where[a - 1] === 'in') a--;
        while (where[b + 1] === 'in') b++;
        return where[a - 1] !== 'port' && where[b + 1] !== 'port';
      };
      const inside = where.indexOf('in'), far = where.findIndex((w, i) => w === 'in' && astray(i));
      if (inside >= 0) out.push(`wire ${route.from}→${route.to}: the cable passes through the robot ${far < 0 ? 'next to its port ' : ''}at ${show(points[far < 0 ? inside : far])}`);
    }
  }
  return out;
}

/** Wires: each goes from a power source's port to a powered part's port. */
export function wireFindings(robot, get) {
  const kind = n => get(robot.parts.find(p => p.n === n)?.part);
  return robot.wires.flatMap(w => [
    !kind(w.from)?.port && `wire ${w.from}→${w.to}: the source has no power-out port`,
    kind(w.from)?.power !== 'source' && `wire ${w.from}→${w.to}: starts at a part that gives no power`,
    !kind(w.to)?.port && `wire ${w.from}→${w.to}: the part has no power-in port`,
  ].filter(Boolean));
}
