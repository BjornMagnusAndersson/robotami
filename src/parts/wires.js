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

   Everything is in robot space at rest (all group frames are plain
   shifts, see robot.js), so the same numbers work for every body.
   --------------------------------------------------------------- */
import { Vector3, CatmullRomCurve3 } from 'three/webgpu';

const LEAD = 0.5;              // how far the cable runs straight out of a port before it bends (units)
const LIFT = 0.2;              // how much a long span arches up (share of its length), so cables hug over things
const PULLED = 0.8;            // an unplugged plug hangs this far out of its port
const CLEAR = 0.45;             // a joint crossing stays this far outside the parts at the joint (room for the cable to pass)
export const SPAN_SAMPLES = 6;  // curve points per span between two control points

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

/** True when the point lies inside (or within `pad` of) any collider shape of the robot. */
export function insideRobot(built, point, pad = 0) {
  const q = new Vector3();
  return built.bodies.some(b => b.colliders.some(c => {
    q.copy(point).applyMatrix4(b.frame.clone().multiply(c.matrix).invert());
    if (c.type === 'box') return Math.abs(q.x) < c.size[0] / 2 + pad && Math.abs(q.y) < c.size[1] / 2 + pad && Math.abs(q.z) < c.size[2] / 2 + pad;
    if (c.type === 'ball') return q.length() < c.r + pad;
    if (c.type === 'cylinder') return Math.hypot(q.x, q.z) < c.r + pad && Math.abs(q.y) < c.h / 2 + pad;
    const y = Math.max(-c.h / 2, Math.min(c.h / 2, q.y));                    // capsule: distance to its middle line
    return Math.hypot(q.x, q.y - y, q.z) < c.r + pad;
  }));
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
  const bodies = new Map(built.bodies.map(b => [b.key, b]));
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
      const segment = { key, points: span(a.pos, a.dir ?? a.out, b.pos, b.dir ?? b.back) };
      if (i < joints.length) key = up.includes(crossings[i]) ? bodies.get(crossings[i]).parent : crossings[i];
      return segment;
    });
    return { from, to, source, plug, joints, segments };
  });
}

/**
 * Control points from point a (leaving along outA) to point b (arriving from the side backB points to): straight
 * out of both ends, and an arch in between when they are far apart.
 */
function span(a, outA, b, backB) {
  const la = a.clone().addScaledVector(outA, LEAD), lb = b.clone().addScaledVector(backB, LEAD);
  const gap = la.distanceTo(lb);
  if (gap < LEAD) return [a.clone(), la, lb, b.clone()];
  const mid = la.clone().add(lb).multiplyScalar(0.5);
  mid.y += LIFT * gap;
  return [a.clone(), la, mid, lb, b.clone()];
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
