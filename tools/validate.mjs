/* The part validator: automatic sanity checks so parts don't sink into parts, float, stick out, hide a port, or move wrong
   (DESIGN.md "Automatic sanity checks"). Every check returns a list of plain-English findings; empty = fine.
   tools/test/validate.test.mjs runs them on every part in the catalogue, so `npm test` fails on a bad part.

   The part standard they check (PARTS.md): origin = where the part attaches, +Y away from its parent;
   size [w, h, d] = the box x ∈ ±w/2, y ∈ [0, h], z ∈ ±d/2 that holds the whole part with its moving pieces at rest. */
import { Box3, Euler, Matrix4, Quaternion, Raycaster, Vector3 } from 'three/webgpu';
import { buildRobot } from '../src/parts/build.js';
import { glandsOf } from '../src/parts/registry.js';
import { lookOf } from '../src/gfx/paint.js';
import { CAPE } from '../src/gfx/drape.js';
import { createWorld, STEP } from '../src/sim/world.js';
import { addRobot, reachBelow } from '../src/sim/robot.js';
import { wireRoutes, densify, insideRobot, offLimits, PORT_ZONE, PLUG } from '../src/parts/wires.js';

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

/**
 * Ports: the power port and its twins (if any) each lie on the part's visible surface – the tip of a gland, or a face
 * the cable plugs straight into – and nothing of the part stands right in front of one (the plug goes there). A gland
 * facing one side (left or right) has a twin facing the other: Spegla puts the part on the robot's other side as its
 * mirror image, and that needs the mirror gland, or its cable leaves where this one's never would (into a wheel, down).
 */
export function portFindings(def) {
  if (!def.port) return [];
  const mesh = meshOf(def), ray = new Raycaster(), out = [], glands = glandsOf(def);
  for (const [i, { pos, dir }] of glands.entries()) {
    const name = i ? `twinPorts[${i - 1}]` : 'port';
    if (!glands.some(g => Math.hypot(g.dir[0] + dir[0], g.dir[1] - dir[1], g.dir[2] - dir[2]) < 0.5)) {   // (back or up: its own mirror)
      out.push(`${def.id} ${name}: faces ${dir[0] > 0 ? 'left' : 'right'} with no twin facing ${dir[0] > 0 ? 'right' : 'left'} (its mirror image on the other side needs one)`);
    }
    const at = new Vector3(...pos), way = new Vector3(...dir);
    ray.set(at.clone().addScaledVector(way, 0.5), way.clone().negate());
    ray.far = 1;
    const hit = ray.intersectObject(mesh, true)[0];
    if (!hit) out.push(`${def.id} ${name}: no surface behind it (floats in the air)`);
    else if (Math.abs(hit.distance - 0.5) > TOL) out.push(`${def.id} ${name}: ${(hit.distance - 0.5).toFixed(2)} away from the surface`);
    ray.set(at.clone().addScaledVector(way, TOL), way);
    ray.far = 0.6;
    if (ray.intersectObject(mesh, true).length) out.push(`${def.id} ${name}: the part itself is in front of it`);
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

/** The box round a part's solid meshes: all but a cape's cloth (the group named CAPE: a picture that has no physics shape). */
function solidBox(root) {
  const box = new Box3();
  /** Add an object and everything under it, but no cape's cloth. */
  const add = o => { if (o.name === CAPE) return; if (o.isMesh) box.union(new Box3().setFromObject(o, true)); else o.children.forEach(add); };
  add(root);
  return box;
}

/** Colliders: together they cover about the same box as the solid mesh (so the part bumps where it looks solid). */
export function colliderFindings(def) {
  const mesh = solidBox(meshOf(def)), shapes = new Box3();
  for (const s of def.collider) shapes.union(shapeBox(s, placeOf(s)));
  for (const link of Object.values(def.links)) {
    const pivot = new Matrix4().makeTranslation(...link.pos);
    for (const s of link.collider) shapes.union(shapeBox(s, pivot.clone().multiply(placeOf(s))));
  }
  const gap = Math.max(...['x', 'y', 'z'].flatMap(a => [Math.abs(mesh.min[a] - shapes.min[a]), Math.abs(mesh.max[a] - shapes.max[a])]));
  return gap > COLLIDER_TOL ? [`${def.id}: colliders (${show(shapes.min)} → ${show(shapes.max)}) don't match the mesh (${show(mesh.min)} → ${show(mesh.max)})`] : [];
}

/** How far a link has turned about its axis against the main body, in radians (0 for no key: the main body itself). */
function turned(bot, key, axis) {
  if (!key) return 0;
  const m = bot.main.rotation(), l = bot.body(key).rotation();
  const rel = new Quaternion(m.x, m.y, m.z, m.w).invert().multiply(new Quaternion(l.x, l.y, l.z, l.w));
  if (rel.w < 0) rel.set(-rel.x, -rel.y, -rel.z, -rel.w);       // the same turn, written the short way round
  return 2 * Math.atan2(rel.x * axis.x + rel.y * axis.y + rel.z * axis.z, rel.w);
}

/**
 * Motion, in headless physics with the part held still (its fixed piece pinned in the air): wheels spin when driven,
 * a free wheel given a spin by hand turns on (a little slower), spinners spin with power, servos reach an angle, claw
 * fingers reach both limits, a springy bend flicked by hand springs back and settles, a free hang let go hangs plumb and
 * still, flicked it swings and settles again, and nothing goes wild.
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
    /** How fast the link turns about its axis now (radians per second). */
    const spin = () => { const v = bot.body(key).angvel(); return Math.abs(v.x * axis.x + v.y * axis.y + v.z * axis.z); };
    if (link.joint === 'free') {
      bot.body(key).setAngvel({ x: axis.x * 10, y: axis.y * 10, z: axis.z * 10 }, true);
      run(0.25);
      if (!(spin() > 5 && spin() < 10)) out.push(`${def.id} ${name}: given a spin by hand it doesn't turn on freely (${spin().toFixed(2)} rad/s after 0.25 s of 10)`);
      continue;
    }
    if (link.joint === 'motor' || link.joint === 'spin') {
      if (link.joint === 'motor') bot.drive(1, 0);           // a spinner spins by itself: it has power
      run(0.5);
      if (spin() < 1) out.push(`${def.id} ${name}: it doesn't spin ${link.joint === 'motor' ? 'when driven' : 'with power'} (${spin().toFixed(2)} rad/s)`);
      bot.drive(0, 0);
      continue;
    }
    if (link.joint === 'bend') {
      // a spring nothing drives: flicked by hand (with nothing weighing it down) it swings, then springs back to how it
      // was built and settles
      const g = w.gravity;
      w.setGravity(0);
      bot.body(key).setAngvel({ x: axis.x * 6, y: axis.y * 6, z: axis.z * 6 }, true);
      run(2);
      w.setGravity(g);
      const got = turned(bot, key, axis) - turned(bot, link.on ? `1:${link.on}` : null, axis);
      if (Math.abs(got) > 0.1 || spin() > 0.5) out.push(`${def.id} ${name}: flicked, it doesn't spring back and settle (${got.toFixed(2)} rad, ${spin().toFixed(2)} rad/s after 2 s)`);
      continue;
    }
    if (link.joint === 'hang') {
      // a free hinge: let go as built it starts hanging plumb and stays still; flicked by hand it swings and its damper
      // calms it, the weight straight below the hinge again
      const body = bot.body(key), hinge = body.translation(), off = () => Math.hypot(body.worldCom().x - hinge.x, body.worldCom().z - hinge.z);
      run(1);
      if (off() > 0.05 || spin() > 0.05) out.push(`${def.id} ${name}: let go as built, it doesn't hang still (${off().toFixed(2)} off plumb, ${spin().toFixed(2)} rad/s after 1 s)`);
      body.setAngvel({ x: axis.x * 4, y: axis.y * 4, z: axis.z * 4 }, true);
      run(4);
      if (off() > 0.05 || spin() > 0.2) out.push(`${def.id} ${name}: flicked, it doesn't swing back down and settle (${off().toFixed(2)} off plumb, ${spin().toFixed(2)} rad/s after 4 s)`);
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
 * shapes, with a little room for the cable's thickness), except right at the two ports where it plugs in and where it
 * runs hidden through a joint (from the pivot out to the seam). A cable that only runs into the robot straight on from
 * a port (a part covers the port, so no route can help) says so: "next to its port".
 */
export function cableFindings(built) {
  const out = [];
  for (const route of wireRoutes(built)) {
    route.segments.forEach((seg, k) => {
      // each point along the cable (every 0.1): at a port, inside the robot, hidden in a joint or out in the open
      const points = densify(seg.points, 0.1);
      const where = points.map(p => (Math.min(p.distanceTo(route.source.pos), p.distanceTo(route.plug.pos)) < PORT_ZONE ? 'port' : insideRobot(built, p, 0.1) ? 'in' : 'out'));
      if (k > 0) for (let i = 0; where[i] === 'in'; i++) where[i] = 'joint';
      if (k < route.segments.length - 1) for (let i = where.length - 1; where[i] === 'in'; i--) where[i] = 'joint';
      /** True when curve point i is inside, on a stretch that doesn't run on from a port. */
      const astray = i => {
        let a = i, b = i;
        while (where[a - 1] === 'in') a--;
        while (where[b + 1] === 'in') b++;
        return where[a - 1] !== 'port' && where[b + 1] !== 'port';
      };
      const inside = where.indexOf('in'), far = where.findIndex((w, i) => w === 'in' && astray(i));
      if (inside >= 0) out.push(`wire ${route.from}→${route.to}: the cable passes through the robot ${far < 0 ? 'next to its port ' : ''}at ${show(points[far < 0 ? inside : far])}`);
    });
  }
  return out;
}

// How tidy cables must be (tidyFindings; B-036)
export const TIDY = {
  start: 2,        // a cable may lie in a no-go place this near its port (a port in one, or right by one, can't help it) …
  seam: 2.5,       // … and this near the joint it comes out of (through the joint's own turning disk)
  loop: 450,       // a segment may wind round at most this many degrees (a coil is 360° more than it needs)
  back: 0.3,       // a cable that comes back this near itself …
  along: 1.5,      // … after this much cable has made a loop
  long: 2.5,       // a segment at most this many times as long as the straight line between its ends …
  ends: 2,         // … plus this much (it runs straight out of its ends first)
  loom: 0.55,      // cables to one branch run together: this share of each lies beside the longer ones …
  beside: 0.45,    // … (this near it)
};

/** True when a port of a wire's route faces straight into a part (the tip of its plug is inside it): no route can help. */
export const coveredPort = (built, route) => [route.source, route.plug].some(e => insideRobot(built, e.pos.clone().addScaledVector(e.dir, PLUG.in + PLUG.h / 2), 0));

/** The length of a line through these points. */
const lengthOf = points => points.reduce((sum, p, i) => sum + (i ? p.distanceTo(points[i - 1]) : 0), 0);

/**
 * How far a cable winds round (points: its middle line, closely spaced), in degrees: seen along each of the three main
 * axes in turn, how far its direction turns round – one way counts up, the other way down, so a cable that goes up,
 * over and down again (an arch) winds 180°, one that coils winds 360° or more – the most of the three. Where the cable
 * runs nearly along the axis it is looking along, the turning starts again (a coil round that axis never does).
 */
export function winding(points) {
  let most = 0;
  for (const axis of [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)]) {
    let sum = 0, before = null;
    for (let i = 1; i < points.length; i++) {
      const d = points[i].clone().sub(points[i - 1]).normalize(), seen = d.addScaledVector(axis, -d.dot(axis));
      if (seen.length() < 0.3) { before = null; continue; }                 // along the axis: it starts again after
      if (before) sum += Math.atan2(before.clone().cross(seen).dot(axis), before.dot(seen));
      before = seen;
    }
    most = Math.max(most, Math.abs(sum));
  }
  return (most * 180) / Math.PI;
}

/**
 * Tidy cables (a built robot, from buildRobot; B-036), as findings (empty = tidy). A wire whose port faces straight into
 * another part (the tip of its plug is inside it: a weird build) is left out – no route can help it.
 *   no-go     a cable never runs over a no-go place – a part's face, a tool's working end, where a moving piece
 *             swings (offLimits) – except near its ends (TIDY.start from a port, TIDY.seam from a joint);
 *   loops     no segment coils: it winds round at most TIDY.loop degrees (see winding), and it never comes back past
 *             itself;
 *   length    a segment is at most TIDY.long times as long as the straight line between its ends, + TIDY.ends;
 *   loom      cables from one source to the same branch (their plugs, or the joints they go through first, near each
 *             other) run together through the source's body: most of each lies beside the longer ones.
 */
export function tidyFindings(built) {
  const out = [], routes = wireRoutes(built);
  for (const route of routes.filter(r => !coveredPort(built, r))) {
    const name = `wire ${route.from}→${route.to}`;
    route.segments.forEach((seg, k) => {
      const points = densify(seg.points, 0.1), off = offLimits(built, seg.key);
      // no-go: a point in a no-go place further than allowed from both of the segment's ends (out of a joint's seam the
      // cable starts in the swing of the joint's own disk: it may run further to get out)
      const [a, b] = [0, 1].map(e => ({ at: e ? seg.points.at(-1) : seg.points[0], may: (e ? k < route.segments.length - 1 : k > 0) ? TIDY.seam : TIDY.start }));
      const stray = points.find(p => off(p) && p.distanceTo(a.at) > a.may && p.distanceTo(b.at) > b.may);
      if (stray) out.push(`${name}: runs over a no-go place at ${show(stray)}`);
      // loops: how far it winds round (a coil), and whether it comes back past itself
      const wind = winding(points);
      if (wind > TIDY.loop) out.push(`${name}: winds ${Math.round(wind)}° round (in body ${seg.key}): a loop`);
      const along = [0];
      for (let i = 1; i < points.length; i++) along.push(along[i - 1] + points[i].distanceTo(points[i - 1]));
      const back = points.findIndex((p, i) => points.some((q, j) => along[j] - along[i] > TIDY.along && p.distanceTo(q) < TIDY.back));
      if (back >= 0) out.push(`${name}: comes back past itself at ${show(points[back])}`);
      const straight = seg.points[0].distanceTo(seg.points.at(-1));
      if (along.at(-1) > TIDY.long * straight + TIDY.ends) out.push(`${name}: ${along.at(-1).toFixed(1)} long for ${straight.toFixed(1)} (in body ${seg.key})`);
    });
  }
  // loom: the cables from one source whose first stops (the plug, or the first joint) lie near each other go the same
  // way; each one runs beside the longer ones of them (a bundle: beside any of them) most of its way
  const stop = r => r.joints[0]?.pos ?? r.plug.pos, first = r => r.segments[0].points;
  for (const a of routes) {
    const longer = routes.filter(b => b !== a && b.source.pos.equals(a.source.pos) && stop(a).distanceTo(stop(b)) <= 1.5 && lengthOf(first(b)) > lengthOf(first(a)));
    if (!longer.length) continue;
    const mid = densify(first(a), 0.1).filter(p => p.distanceTo(a.source.pos) > 0.8 && p.distanceTo(first(a).at(-1)) > 0.8);   // away from its ends
    const beside = longer.flatMap(b => densify(first(b), 0.1)), share = mid.filter(p => beside.some(q => q.distanceTo(p) < TIDY.beside)).length / Math.max(mid.length, 1);
    if (mid.length > 5 && share < TIDY.loom) out.push(`wire ${a.from}→${a.to}: runs beside the cables going its way only ${Math.round(100 * share)} % of the way (not a loom)`);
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
