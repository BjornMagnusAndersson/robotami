// @ts-check
/* ---------------------------------------------------------------
   Will it tip? The sums behind the weight view (src/workshop/weight.js),
   worked out from a built robot's real masses, shapes and joints – the
   same numbers the physics gets (src/sim/robot.js) – without running
   any physics:
     - its weight, and its centre of weight (every shape's mass at the
       shape's middle)
     - what it stands on: the lowest points of its shapes, and the
       wheels and casters it would come to rest on by leaning a little
       (a small caster beside big wheels; bodywork that would hit the
       floor doesn't count: that is tipping). Round them goes the
       support shape
     - the plumb point: the centre of weight straight down on the floor.
       Inside the support shape the robot stands; outside it tips. How
       far inside counts against how high the weight sits: `slack` is
       the slope (degrees) the floor could have before it tips
     - the worst case as its servos turn: every servo is tried over its
       whole range (one at a time, the others staying at their worst so
       far), leaving out poses that would push an arm into the floor
   Verdicts: green = stands with room to spare, amber = near the edge
   (it tips on a slope or with a push), red = it tips.
   Plain numbers in, plain numbers out: unit-tested in Node against the
   real physics (tools/test/balance.test.mjs).
   --------------------------------------------------------------- */
import { Matrix4, Quaternion, Vector3 } from 'three/webgpu';

const TOUCH = 0.08;                               // points this close to the lowest one (units) stand on the floor
const LEAN = Math.tan((10 * Math.PI) / 180);      // …and so do wheels and casters it reaches by leaning up to 10°
const SAFE = 15;                                  // green: the floor could slope this much (degrees) before it tips
const REACH = TOUCH + LEAN * 10;                  // …if they are no higher than this (leaning over something 10 units long)
const SLIDES = 0.1;                               // a shape with no more friction than this is a caster
const DIG = 0.05;                                 // a pose that pushes a moving piece this far into the floor is left out
const STEP = Math.PI / 12;                        // a servo's range is tried in steps of about this (15°)
const PASSES = 2;                                 // how many times the servos are gone through, looking for the worst pose
const RIM = 12;                                   // points round each end of a cylinder
const TRAIL = 12;                                 // steps of the path from where the weight is to the worst case

/**
 * The points a collider shape may touch the floor with, in the space matrix m puts it in: [x, y, z, r, foot] each –
 * corners of a box, points round both ends of a cylinder (r = 0), the middle of a ball or of each end of a capsule with
 * its radius r (a ball's lowest point is always r under its middle, however it is turned). foot = 1 for a wheel or a
 * caster (something made to stand on), else 0.
 * @param {Collider} c
 * @param {Matrix4} m
 * @param {number} foot
 * @param {number[][]} out
 */
function touchPoints(c, m, foot, out) {
  const p = new Vector3();
  /** Add the shape's own point (x, y, z), with radius r. */
  const add = (x, y, z, r = 0) => { p.set(x, y, z).applyMatrix4(m); out.push([p.x, p.y, p.z, r, foot]); };
  if (c.type === 'box') {
    for (let i = 0; i < 8; i++) add((i & 1 ? 0.5 : -0.5) * c.size[0], (i & 2 ? 0.5 : -0.5) * c.size[1], (i & 4 ? 0.5 : -0.5) * c.size[2]);
  } else if (c.type === 'ball') add(0, 0, 0, c.r);
  else if (c.type === 'capsule') { add(0, c.h / 2, 0, c.r); add(0, -c.h / 2, 0, c.r); } else {
    for (const y of [c.h / 2, -c.h / 2]) for (let i = 0; i < RIM; i++) add(Math.cos((i / RIM) * 2 * Math.PI) * c.r, y, Math.sin((i / RIM) * 2 * Math.PI) * c.r);
  }
}

/**
 * The shape round a set of floor points: its corners [x, z] in order round it (fewer than three when the points are
 * one spot or lie in a line).
 * @param {number[][]} points  [x, z] each
 * @returns {number[][]}
 */
export function hullOf(points) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]).filter((p, i, all) => !i || Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1]) > 1e-6);
  if (sorted.length < 3) return sorted;
  /** Above 0 when the way o → a → b turns left. */
  const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  /** Half of the shape: the points of `list` that keep turning left. */
  const half = list => {
    const out = [];
    for (const p of list) {
      while (out.length >= 2 && turn(out[out.length - 2], out[out.length - 1], p) <= 1e-9) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

/** How far the floor point (x, z) is from the line piece a → b. */
function toEdge(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], len = dx * dx + dz * dz;
  const t = len ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / len)) : 0;
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}

/**
 * How far inside a support shape (from hullOf) the floor point (x, z) is: the distance to its nearest edge – below 0
 * when the point is outside (then: how far outside). A shape that is one spot or a line has no inside.
 * @param {number[][]} hull
 * @param {number} x
 * @param {number} z
 */
export function marginIn(hull, x, z) {
  if (!hull.length) return -Infinity;
  let nearest = Infinity, inside = hull.length > 2;
  hull.forEach((a, i) => {
    const b = hull[(i + 1) % hull.length];
    nearest = Math.min(nearest, toEdge(x, z, a, b));
    if ((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]) < 0) inside = false;
  });
  return inside ? nearest : -nearest;
}

/** The verdict for a margin (units inside the support shape) and a slack (degrees): 'green', 'amber' or 'red'. */
const verdictOf = (margin, slack) => (margin <= 0 ? 'red' : slack < SAFE ? 'amber' : 'green');

/**
 * Where a built robot's weight is and whether it will tip (see the top of this file), in the robot's own space:
 * { mass, floor (the height of its lowest point), com (its centre of weight as built: a Vector3), support (the
 * support shape's corners [x, z]), margin (units the plumb point is inside it; below 0 = outside), slack (degrees
 * the floor could slope before it tips; below 0 = it tips), verdict, worst: { com, support, margin, slack, verdict,
 * angles (Map: body key → radians) } – the same for the worst pose its servos can turn it to – and trail (the centres
 * of weight on the way from as built to the worst pose: Vector3s; one point when no servo matters) }.
 * @param {Built} built
 */
export function balanceOf(built) {
  const index = new Map(built.bodies.map((b, i) => [b.key, i]));
  const bodies = built.bodies.map(b => {
    const com = new Vector3(), points = [], m = new Matrix4(), p = new Vector3();
    let mass = 0;
    const wheel = b.joint?.link.joint === 'motor';
    for (const c of b.colliders) {
      m.multiplyMatrices(b.frame, c.matrix);
      com.addScaledVector(p.setFromMatrixPosition(m), c.mass);
      mass += c.mass;
      touchPoints(c, m, wheel || (c.friction ?? 1) <= SLIDES ? 1 : 0, points);
    }
    const servo = b.joint?.link.joint === 'servo';
    return {
      key: b.key, parent: b.parent === null ? -1 : index.get(b.parent), mass, com: mass ? com.divideScalar(mass) : com, points,
      pivot: new Vector3().setFromMatrixPosition(b.frame), axis: b.joint?.axis.clone().normalize() ?? null,
      range: servo ? b.joint.link.limits ?? [-Math.PI, Math.PI] : null,
      moved: false,                                          // true when it hangs from a servo (worked out below)
    };
  });
  for (const b of bodies) b.moved = !!b.range || (b.parent >= 0 && bodies[b.parent].moved);   // parents come first
  const mass = bodies.reduce((sum, b) => sum + b.mass, 0), servos = bodies.filter(b => b.range);
  const moves = bodies.map(() => new Matrix4()), turn = new Matrix4(), q = new Quaternion(), v = new Vector3(), turned = new Vector3();
  // what no servo moves (the base, wheels) is worked out once: its lowest point – a servo can't push an arm further
  // down than this –, its points near the floor as [x, z, height, foot] and its weight times where it is
  const fixed = bodies.filter(b => !b.moved), stillCom = new Vector3();
  const ground = Math.min(...fixed.flatMap(b => b.points.map(p => p[1] - p[3])));
  const still = fixed.flatMap(b => b.points.filter(p => p[1] - p[3] <= ground + REACH).map(p => [p[0], p[2], p[1] - p[3], p[4]]));
  for (const b of fixed) stillCom.addScaledVector(b.com, b.mass);

  /**
   * The robot standing with its servos turned by `angles` (body key → radians; none = as built): where its weight is
   * and what it stands on – or null for a pose that pushes a moving piece into the floor.
   * @param {Map<string, number>} angles
   */
  function stand(angles) {
    const com = stillCom.clone(), low = [...still];
    let floor = ground;
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i], move = moves[i];
      if (!b.moved) { move.identity(); continue; }
      move.copy(moves[b.parent]);
      const angle = angles.get(b.key) ?? 0;
      if (angle) {                                           // turn it about its joint: shift to the pivot, turn, shift back
        turn.makeRotationFromQuaternion(q.setFromAxisAngle(b.axis, angle)).setPosition(v.copy(b.pivot).sub(turned.copy(b.pivot).applyQuaternion(q)));
        move.multiply(turn);
      }
      com.addScaledVector(v.copy(b.com).applyMatrix4(move), b.mass);
      for (const [x, y, z, r, foot] of b.points) {
        v.set(x, y, z).applyMatrix4(move);
        if (v.y - r > ground + REACH) continue;
        if (angles.size && v.y - r < ground - DIG) return null;
        low.push([v.x, v.z, v.y - r, foot]);
        floor = Math.min(floor, v.y - r);
      }
    }
    com.divideScalar(mass || 1);
    // what touches the floor, then the wheels and casters it comes to rest on by leaning a little towards them
    const core = hullOf(low.filter(p => p[2] <= floor + TOUCH));
    const support = hullOf(low.filter(p => p[2] <= floor + TOUCH || (p[3] && p[2] - floor <= TOUCH - LEAN * Math.min(0, marginIn(core, p[0], p[1])))));
    const margin = marginIn(support, com.x, com.z), slack = (Math.atan2(margin, Math.max(com.y - floor, 1e-6)) * 180) / Math.PI;
    return { com, floor, support: support.map(([x, z]) => [x, z]), margin, slack, verdict: verdictOf(margin, slack) };
  }

  const none = new Map(), rest = stand(none), angles = new Map();
  let worst = rest;
  for (let pass = 0; pass < PASSES && servos.length; pass++) {
    for (const s of servos) {
      const [lo, hi] = s.range, steps = Math.max(1, Math.ceil((hi - lo) / STEP)), was = angles.get(s.key) ?? 0;
      let best = was;
      for (let i = 0; i <= steps; i++) {
        const pose = stand(angles.set(s.key, lo + ((hi - lo) * i) / steps));
        if (pose && pose.slack < worst.slack - 1e-9) { worst = pose; best = lo + ((hi - lo) * i) / steps; }
      }
      angles.set(s.key, best);
    }
  }
  for (const [key, angle] of angles) if (!angle) angles.delete(key);
  // the way there: every servo turning evenly from as built to its worst (poses into the floor are skipped)
  const trail = [rest.com];
  for (let i = 1; i <= TRAIL && angles.size; i++) {
    const pose = i === TRAIL ? worst : stand(new Map([...angles].map(([key, angle]) => [key, (angle * i) / TRAIL])));
    if (pose) trail.push(pose.com);
  }
  return { mass, ...rest, worst: { ...worst, angles }, trail };
}
