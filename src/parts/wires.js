// @ts-check
/* ---------------------------------------------------------------
   Where a robot's power wires run (no drawing here, so tests and the
   validator can use it; src/gfx/cable.js draws them).

   A wire runs from the source's gold port to the powered part's port.
   Each port says which way the cable leaves it (portDir). If the
   two ends sit on different moving pieces (the claw on a servo arm),
   the cable crosses every joint in between on the joint's axis, just
   outside the parts there – like a real robot's cable at a hinge.
   That splits the cable into segments, one per rigid group: each
   segment moves with its own body, so the cable bends at the joint
   and never has to be worked out again while the robot moves.

   A segment that would run through the robot (a weird robot: a part
   in the way) is taken round it: where the curve first dips into a
   part, that spot is pushed out through the part's nearest side
   (rather over the top than underneath) and becomes a new bend; then
   the curve is checked again, a few times at most (B-012).

   Everything is in robot space at rest (all group frames are plain
   shifts, see robot.js), so the same numbers work for every body.
   --------------------------------------------------------------- */
import { Vector3, CatmullRomCurve3 } from 'three/webgpu';

const LEAD = 0.5;              // how far the cable runs straight out of a port before it bends (units)
const LIFT = 0.2;              // how much a long span arches up (share of its length), so cables hug over things
const PULLED = 0.8;            // an unplugged plug hangs this far out of its port
const CLEAR = 0.45;            // a joint crossing stays this far outside the parts at the joint (room for the cable to pass)
const TOUCH = 0.12;            // a cable's middle closer than this to the robot's skin runs through it (the cable's radius)
const ROOM = 0.5;              // a bend that takes a cable round a part keeps this far off its skin
export const PORT_ZONE = 0.35; // this close to its two ports a cable may touch the parts (it plugs in there)
const DETOURS = 8;             // at most this many bends are added to one segment to take it round the robot
const UNDER = 1;               // leaving a part through its bottom counts as this much further (cables go over, not under)
export const SPAN_SAMPLES = 6;  // curve points per span between two control points
export const MAX_POINTS = 5 + DETOURS;   // control points of one segment, at most

/** A port of part p in robot space: { pos, dir, key } (key = the rigid group the part belongs to). */
function portOf(p) {
  return {
    pos: new Vector3(...p.def.port).applyMatrix4(p.matrix),
    dir: new Vector3(...p.def.portDir).transformDirection(p.matrix),
    key: p.group,
  };
}

/** The keys from group `key` up to the root ('main'), using the groups' parents. */
function upPath(bodies, key) {
  const path = [];
  for (let b = bodies.get(key); b; b = bodies.get(b.parent)) path.push(b.key);
  return path;
}

const solidsOf = new WeakMap();               // per built robot: its collider shapes, ready for point tests
/**
 * The collider shapes of a built robot at rest, each with `inverse`: the matrix that takes a robot-space point into
 * the shape's own space, and a ball round it (`centre`, `reach`) for a quick "nowhere near". Made once per built robot.
 */
function solids(built) {
  if (!solidsOf.has(built)) {
    solidsOf.set(built, built.bodies.flatMap(b => b.colliders.map(c => {
      const at = b.frame.clone().multiply(c.matrix);
      const reach = c.type === 'box' ? Math.hypot(...c.size) / 2 : c.type === 'ball' ? c.r : c.type === 'cylinder' ? Math.hypot(c.r, c.h / 2) : c.r + c.h / 2;
      return { c, inverse: at.clone().invert(), centre: new Vector3().setFromMatrixPosition(at), reach };
    })));
  }
  return solidsOf.get(built);
}

const q = new Vector3();                            // scratch: a point in a shape's own space

/** True when the point lies inside (or within `pad` of) one collider shape s (from solids()). */
function within(s, point, pad) {
  const { c } = s;
  if (point.distanceToSquared(s.centre) > (s.reach + pad) ** 2) return false;
  q.copy(point).applyMatrix4(s.inverse);
  if (c.type === 'box') return Math.abs(q.x) < c.size[0] / 2 + pad && Math.abs(q.y) < c.size[1] / 2 + pad && Math.abs(q.z) < c.size[2] / 2 + pad;
  if (c.type === 'ball') return q.length() < c.r + pad;
  if (c.type === 'cylinder') return Math.hypot(q.x, q.z) < c.r + pad && Math.abs(q.y) < c.h / 2 + pad;
  const y = Math.max(-c.h / 2, Math.min(c.h / 2, q.y));                    // capsule: distance to its middle line
  return Math.hypot(q.x, q.y - y, q.z) < c.r + pad;
}

/** True when the point lies inside (or within `pad` of) any collider shape of the robot. */
export function insideRobot(built, point, pad = 0) {
  return solids(built).some(s => within(s, point, pad));
}

const STEP = 0.1;                                    // how finely a way out of the robot is felt for (units)
const UP = new Vector3(0, 1, 0), ACROSS = new Vector3(1, 0, 0);
const ways = Array.from({ length: 8 }, () => new Vector3()), up = new Vector3(), side = new Vector3(), probe = new Vector3();

/**
 * Move a point that lies in the robot out of it, at right angles to the way the cable runs there (`along`, a unit
 * vector): it feels along eight directions round the cable – up, down, both sides and between them – for the
 * nearest spot ROOM clear of every part, where going over the top counts as a bit nearer and going underneath as
 * UNDER further (cables go over things, not under them). Returns the new point, or null when there is no way out
 * within 4 units.
 */
function pushOut(list, point, along) {
  const ref = Math.abs(along.y) < 0.9 ? UP : ACROSS;                    // "up" as seen from the cable (across a standing one)
  up.copy(ref).addScaledVector(along, -along.dot(ref)).normalize();
  side.crossVectors(along, up);
  ways.forEach((way, i) => way.copy(up).multiplyScalar(Math.cos(i * Math.PI / 4)).addScaledVector(side, Math.sin(i * Math.PI / 4)));
  let best = null, cost = Infinity;
  for (const way of ways) {
    const bias = way.y > 0.5 ? 0.8 : 1, extra = way.y < -0.5 ? UNDER : 0;
    for (let far = STEP; far < 4 && far * bias + extra < cost; far += STEP) {
      probe.copy(point).addScaledVector(way, far);
      if (!list.some(s => within(s, probe, ROOM))) { cost = far * bias + extra; best = probe.clone(); break; }
    }
  }
  return best;
}

/**
 * Where the cable crosses the joint of moving group `link` (a body with a joint): on the joint's axis, on whichever
 * side is clear of the robot first, CLEAR further out. Returns { pos, axis, key }.
 */
function jointCrossing(built, link) {
  const pivot = new Vector3().setFromMatrixPosition(link.frame), axis = link.joint.axis, pos = new Vector3();
  for (let out = 0.1; out < 4; out += 0.05) {
    for (const side of [1, -1]) {
      pos.copy(pivot).addScaledVector(axis, side * out);
      if (!insideRobot(built, pos, CLEAR)) return { pos, axis, key: link.key };
    }
  }
  return { pos, axis, key: link.key };
}

/** The direction from joint crossing j towards point p, at right angles to the joint's axis. */
function across(j, p) {
  const d = p.clone().sub(j.pos);
  d.addScaledVector(j.axis, -d.dot(j.axis));
  return d.lengthSq() > 1e-6 ? d.normalize() : new Vector3(0, 1, 0);
}

/**
 * The route of every wire of a built robot (from buildRobot). For each wire: { from, to, segments, source, plug,
 * joints }. segments: [{ key, points }] – the control points of a Catmull-Rom curve in robot space, one segment per
 * rigid group it passes; the last segment ends in the plug. source and plug: { pos, dir, key } (the ports);
 * joints: [{ pos, axis, key, back, out }] where the cable crosses a joint (back, out: the ways it comes in and leaves).
 */
export function wireRoutes(built) {
  const part = n => built.parts.find(p => p.n === n);          // the placed part numbered n
  const bodies = new Map(built.bodies.map(b => [b.key, b])), list = solids(built);
  return built.robot.wires.map(({ from, to }) => {
    const source = portOf(part(from)), plug = portOf(part(to));
    // the groups between the two ends: up from the source to the shared group, then down to the plug's group
    const up = upPath(bodies, source.key), down = upPath(bodies, plug.key);
    const shared = up.find(k => down.includes(k));
    const crossings = [...up.slice(0, up.indexOf(shared)), ...down.slice(0, down.indexOf(shared)).reverse()];
    const joints = crossings.map(k => jointCrossing(built, bodies.get(k)));
    const stops = [source, ...joints, plug];
    // at a joint the cable comes in and goes out at right angles to the axis: in from where it was, out towards
    // where it goes next (the bend between them hides in the joint's cable bushing)
    const near = s => (s.dir ? s.pos.clone().addScaledVector(s.dir, LEAD) : s.pos);    // a port's point in front of it
    for (const [i, j] of joints.entries()) {
      j.back = across(j, near(stops[i]));
      j.out = across(j, near(stops[i + 2]));
    }
    // each segment moves with the group it lies in: crossing a joint on the way up leads to its parent group,
    // on the way down into the joint's own group (a point on a joint's axis stays put in both)
    let key = source.key;
    const segments = stops.slice(1).map((b, i) => {
      const a = stops[i];
      const segment = { key, points: span(a.pos, a.dir ?? a.out, b.pos, b.dir ?? b.back, list) };
      if (i < joints.length) key = up.includes(crossings[i]) ? bodies.get(crossings[i]).parent : crossings[i];
      return segment;
    });
    return { from, to, source, plug, joints, segments };
  });
}

/**
 * Control points from point a (leaving along outA) to point b (arriving from the side backB points to): straight
 * out of both ends, and an arch in between when they are far apart. With the robot's shapes (`list`, from solids())
 * the curve is taken round them: the straight runs reach further out when a part sits right in front of a port, and
 * bends are added where the curve would pass through a part (see aroundRobot).
 */
export function span(a, outA, b, backB, list = []) {
  const la = lead(list, a, outA), lb = lead(list, b, backB);
  const gap = la.distanceTo(lb);
  if (gap < LEAD) return aroundRobot(list, [a.clone(), la, lb, b.clone()]);
  const mid = la.clone().add(lb).multiplyScalar(0.5);
  mid.y += LIFT * gap;
  return aroundRobot(list, [a.clone(), la, mid, lb, b.clone()]);
}

/**
 * The point in front of a port (or joint crossing) where the cable may start to bend: LEAD out along `dir`, or
 * further while that is still inside the robot (a part right in front of the port) – up to 2 units more.
 */
function lead(list, from, dir) {
  const p = from.clone().addScaledVector(dir, LEAD);
  for (let more = 0; more < 8 && list.some(s => within(s, p, TOUCH)); more++) p.addScaledVector(dir, 0.25);
  return list.some(s => within(s, p, TOUCH)) ? from.clone().addScaledVector(dir, LEAD) : p;
}

const samples = Array.from({ length: (MAX_POINTS - 1) * SPAN_SAMPLES + 1 }, () => new Vector3());   // scratch curve points
const END = 0, IN = 1, OUT = 2;                            // where a curve point is (see aroundRobot)

/**
 * Take a cable's control points round the robot (list: its shapes, from solids()): its bends out of the parts, then
 * find the first stretch where the curve runs through a part, push the middle of it out through the part's side (see
 * pushOut) and make that a bend; then look again – DETOURS times at most. Bends go between the two straight runs out
 * of the ends. Stretches on the cable's way come first; one that runs on from an end (a part covers the port) can
 * only be made shorter, so it comes last. Changes the list of points and returns it.
 */
function aroundRobot(list, points) {
  if (!list.length) return points;
  const a = points[0], b = points.at(-1);
  const along = points.at(-2).clone().sub(points[1]).normalize();
  for (const p of points.slice(2, -2)) if (list.some(s => within(s, p, TOUCH))) p.copy(pushOut(list, p, along) ?? p);   // the arch's top first: out of any part
  for (let bends = 0; bends < DETOURS; bends++) {
    const n = curvePoints(points, samples);
    // each curve point: next to an end (where it plugs in), inside the robot, or out in the open
    const where = samples.slice(0, n).map(p => (p.distanceTo(a) < PORT_ZONE || p.distanceTo(b) < PORT_ZONE ? END : list.some(s => within(s, p, TOUCH)) ? IN : OUT));
    const stretches = [];                                                   // each stretch inside: { first, last, fromEnd }
    for (let i = 0; i < n; i++) {
      if (where[i] !== IN) continue;
      const first = i;
      while (where[i + 1] === IN) i++;
      stretches.push({ first, last: i, fromEnd: where[first - 1] === END || where[i + 1] === END });
    }
    const next = stretches.find(st => !st.fromEnd) ?? stretches[0];        // one on its way first, then one from an end
    if (!next) break;
    const i = (next.first + next.last) >> 1;                                // the middle of the stretch inside
    const here = samples[Math.min(i + 1, n - 1)].clone().sub(samples[Math.max(i - 1, 0)]).normalize();   // the way the cable runs there
    const bend = pushOut(list, samples[i], here), k = i / SPAN_SAMPLES;
    if (!bend || points.some(p => p.distanceTo(bend) < 0.1)) break;         // no way round, or no better way than before
    if (Number.isInteger(k) && k >= 2 && k <= points.length - 3) points[k] = bend;          // on a bend already: move it
    else points.splice(Math.min(Math.max(Math.floor(k) + 1, 2), points.length - 2), 0, bend);
  }
  return points;
}

/** The control points of a route's last segment with its plug pulled out of the port (an unplugged wire). */
export function unpluggedPoints(route) {
  const last = route.segments[route.segments.length - 1].points, { pos, dir } = route.plug;
  const out = pos.clone().addScaledVector(dir, PULLED);
  return [...last.slice(0, -2), out.clone().addScaledVector(dir, LEAD), out];
}

/**
 * Sample a list of control points as a smooth curve: SPAN_SAMPLES points per span, written into `out` (a long enough
 * list of Vector3s). Returns how many points it wrote.
 */
export function curvePoints(points, out) {
  const curve = curves.get(points.length) ?? curves.set(points.length, new CatmullRomCurve3([], false, 'centripetal')).get(points.length);
  curve.points = points;
  const n = (points.length - 1) * SPAN_SAMPLES;
  for (let i = 0; i <= n; i++) curve.getPoint(i / n, out[i]);
  return n + 1;
}
const curves = new Map();                                  // one reusable curve per number of control points
