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

   Cable management (the owner: "no loose spaghetti"): a segment runs
   straight out of its port, then down onto the skin of its own body
   and along it, a hair off the surface, turning corners in small
   round bends, and small clips hold it down about every 1.3 units.
   The way is found on a grid of little cubes round the body (see
   skinGrid): cubes near the body's skin are pulled onto it, cubes in
   the air cost three times as much, every turn costs a little (so
   runs are long and straight, like tidy wiring), the top and the
   front cost more than the back, sides and underside, and cubes
   where a moving piece swings, over a free socket or on top of
   another cable cost more. Other bodies (they move) and the plugs,
   sleeves and bushings of every cable are kept clear of.
   (A later lesson could add cable channels under the armour plates:
   cubes inside a plate that cost less than its skin.)

   Everything is in robot space at rest (all group frames are plain
   shifts, see robot.js), so the same numbers work for every body.
   --------------------------------------------------------------- */
import { Vector3, Matrix4, Quaternion, Box3, CatmullRomCurve3 } from 'three/webgpu';

export const RADIUS = 0.12;    // the cable's thickness (radius; units: 1 = 10 cm)
// what is drawn round the cable's ends (src/gfx/cable.js draws them; the routing keeps clear of them)
export const SLEEVE = { r: 0.22, h: 0.34 };          // the brass sleeve on the power source's port (centred on the port)
export const PLUG = { r: 0.2, h: 0.44, in: 0.18 };   // the plug in a part's port (its middle `in` out of the port)
export const BUSHING = { r: 0.27, h: 0.34 };         // where a cable crosses a joint (centred on the crossing, along the axis)
export const GAP = RADIUS + 0.03;  // a cable on a surface: its middle this far off the skin (it lies on it, a hair off)

const CELL = 0.25;             // the size of the routing grid's cubes
const SKIN = GAP + 2.4 * CELL; // a cube this near its body's skin is pulled onto it
const SPARE = 0.1;             // other bodies move: they are kept this much further away
const AIR = 3;                 // a cube of cable in the air costs this much more than one on the skin
const TURN = 0.4;              // a turn costs as much as this much more cable (long straight runs look tidy)
const SWEPT = 4;               // a cube where a moving piece swings costs this many times more
const CROWD = 3;               // a cube on top of another cable costs this many times more (they run side by side)
const SOCKET = 1.5;            // a cube over a free socket costs this much more (parts go there)
const BEND = 0.2;              // the radius of a cable's bends on the skin
const SWING = 0.4;             // the radius of its bends in the air (out of a plug, down onto the skin)
const LEADS = { source: SLEEVE.h / 2 + 0.1, plug: PLUG.in + PLUG.h / 2 + 0.05, joint: BUSHING.r + 0.1 };   // straight out of each end
const CLIPS = 1.3;             // clips at most this far apart along a run on the skin
// the searches for a cable's way (see findWay): how eagerly each heads for the goal, and how many grid cubes it may
// look at before it gives up (after the last: an arch round the parts, see span)
const SEARCHES = [[2, 6000], [8, 12000]];

const LEAD = 0.5;              // the loose cable (span): how far it runs straight out of a port before it bends
const LIFT = 0.2;              // how much a long span arches up (share of its length), so cables hug over things
const PULLED = 0.8;            // an unplugged plug hangs this far out of its port
const CLEAR = 0.45;            // a joint crossing stays this far outside the parts at the joint (room for the cable to pass)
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

/**
 * A shape c (a collider: box, ball, cylinder or capsule) placed by matrix `at`, ready for point tests: `inverse`
 * takes a robot-space point into its own space, and a ball round it (centre, reach) says "nowhere near" quickly.
 * key: the body it belongs to; room: how far a cable keeps off it (when routing).
 */
function solid(c, at, key, room = 0) {
  const reach = c.type === 'box' ? Math.hypot(...c.size) / 2 : c.type === 'ball' ? c.r : c.type === 'cylinder' ? Math.hypot(c.r, c.h / 2) : c.r + c.h / 2;
  return { c, key, room, at, inverse: at.clone().invert(), centre: new Vector3().setFromMatrixPosition(at), reach };
}

const solidsOf = new WeakMap();               // per built robot: its collider shapes, ready for point tests
/** The collider shapes of a built robot at rest (see solid), each with the key of its body. Made once per built robot. */
function solids(built) {
  if (!solidsOf.has(built)) solidsOf.set(built, built.bodies.flatMap(b => b.colliders.map(c => solid(c, b.frame.clone().multiply(c.matrix), b.key))));
  return solidsOf.get(built);
}

const q = new Vector3();                            // scratch: a point in a shape's own space

/**
 * How far a point is outside shape s (from solid()); negative inside. With `out` (a Vector3), the way straight out of
 * the shape from there (robot space) is written into it too.
 */
function distance(s, point, out) {
  const { c } = s;
  q.copy(point).applyMatrix4(s.inverse);
  let d;
  if (c.type === 'box') {
    const x = Math.abs(q.x) - c.size[0] / 2, y = Math.abs(q.y) - c.size[1] / 2, z = Math.abs(q.z) - c.size[2] / 2, most = Math.max(x, y, z);
    d = Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(most, 0);
    if (out && most > 0) out.set(Math.max(x, 0) * Math.sign(q.x), Math.max(y, 0) * Math.sign(q.y), Math.max(z, 0) * Math.sign(q.z));
    else if (out) out.set(most === x ? Math.sign(q.x) : 0, most === y && most !== x ? Math.sign(q.y) : 0, most === z && most !== x && most !== y ? Math.sign(q.z) : 0);
  } else if (c.type === 'cylinder') {
    const across = Math.hypot(q.x, q.z), r = across - c.r, y = Math.abs(q.y) - c.h / 2;
    d = Math.hypot(Math.max(r, 0), Math.max(y, 0)) + Math.min(Math.max(r, y), 0);
    if (out) {
      const side = across > 1e-9 ? Math.max(r, 0) || (r > y ? 1 : 0) : 0, top = Math.max(y, 0) || (y >= r ? 1 : 0);
      out.set(across > 1e-9 ? side * q.x / across : 0, top * Math.sign(q.y), across > 1e-9 ? side * q.z / across : 0);
    }
  } else {                                                // a ball, or a capsule (a ball swept along its middle line)
    const y = c.type === 'ball' ? 0 : Math.max(-c.h / 2, Math.min(c.h / 2, q.y));
    d = Math.hypot(q.x, q.y - y, q.z) - c.r;
    if (out) out.set(q.x, q.y - y, q.z);
  }
  if (out) out.transformDirection(s.at);                // back into robot space, made a unit vector
  return d;
}

/** True when the point lies inside (or within `pad` of) one shape s (from solids()). */
const within = (s, point, pad) => point.distanceToSquared(s.centre) < (s.reach + pad) ** 2 && distance(s, point) < pad;

/** True when the point lies inside (or within `pad` of) any collider shape of the robot. */
export function insideRobot(built, point, pad = 0) {
  return solids(built).some(s => within(s, point, pad));
}

/**
 * The smallest (distance from a shape − the room kept off it) over a list of shapes, but no more than `limit`. With
 * `out`, the way out of the nearest shape is written into it (left alone when none is nearer than the limit).
 */
function nearest(list, point, limit, out) {
  let best = limit, which = null;
  for (const s of list) {
    if (point.distanceTo(s.centre) - s.reach - s.room >= best) continue;
    const d = distance(s, point) - s.room;
    if (d < best) { best = d; which = s; }
  }
  if (out && which) distance(which, point, out);
  return best;
}

const UP = new Vector3(0, 1, 0), ACROSS = new Vector3(1, 0, 0);

/** A cylinder (see solid) of radius r and length h standing along dir, its middle `shift` out from pos along dir. */
function stub(pos, dir, r, h, shift) {
  const at = new Matrix4().compose(pos.clone().addScaledVector(dir, shift), new Quaternion().setFromUnitVectors(UP, dir), new Vector3(1, 1, 1));
  return solid({ type: 'cylinder', r, h }, at, null, GAP);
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
 * joints }. segments: [{ key, points, clips }] – one per rigid group the cable passes: `points`, the cable's middle
 * line in robot space (straight runs and small round bends, from the first end to the last); `clips`: where clips
 * hold it, [{ pos, along, up, at }] (along: the way the cable runs, up: out of the surface, at: the number of the
 * point the clip's run starts at). The last segment ends in the plug. source and plug: { pos, dir, key } (the
 * ports); joints: [{ pos, axis, key, back, out }] where the cable crosses a joint (back, out: the ways it comes in
 * and leaves). The same robot always gets the very same routes, so the last few are remembered (the shop and the
 * test hall build the same robot; painting and undo build it again): don't change what comes back.
 */
export function wireRoutes(built) {
  const id = JSON.stringify([built.robot.parts.map(({ paint, ...p }) => p), built.robot.wires]);   // paint moves no cable
  if (!routesOf.has(id)) {
    routesOf.set(id, findRoutes(built));
    if (routesOf.size > 8) routesOf.delete(routesOf.keys().next().value);   // the oldest goes
  }
  return routesOf.get(id);
}
const routesOf = new Map();                         // robot (its parts and wires, as text) → its routes

/** Work out the routes of every wire of a built robot (see wireRoutes). */
function findRoutes(built) {
  const part = n => built.parts.find(p => p.n === n);          // the placed part numbered n
  const bodies = new Map(built.bodies.map(b => [b.key, b])), list = solids(built);
  const plans = built.robot.wires.map(({ from, to }) => {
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
    return { from, to, source, plug, joints, crossings, up, stops };
  });
  // what is drawn at the cables' ends: every cable keeps clear of all of them
  const ends = plans.flatMap(({ source, plug, joints }) => [
    stub(source.pos, source.dir, SLEEVE.r, SLEEVE.h, 0),
    stub(plug.pos, plug.dir, PLUG.r, PLUG.in + PLUG.h / 2, (PLUG.in + PLUG.h / 2) / 2),
    ...joints.map(j => stub(j.pos, j.axis, BUSHING.r, BUSHING.h, 0)),
  ]);
  const grids = new Map();                                       // one routing grid per body, made when first needed
  /** The routing grid of body `key`. */
  const gridOf = key => grids.get(key) ?? grids.set(key, skinGrid(built, key, list, ends)).get(key);
  return plans.map(({ from, to, source, plug, joints, crossings, up, stops }) => {
    // each segment moves with the group it lies in: crossing a joint on the way up leads to its parent group,
    // on the way down into the joint's own group (a point on a joint's axis stays put in both)
    let key = source.key;
    const segments = stops.slice(1).map((b, i) => {
      const a = stops[i];
      const segment = { key, ...gridOf(key).route(
        a.pos, a.dir ?? a.out, i === 0 ? LEADS.source : LEADS.joint,
        b.pos, b.dir ?? b.back, b === plug ? LEADS.plug : LEADS.joint) };
      if (i < joints.length) key = up.includes(crossings[i]) ? bodies.get(crossings[i]).parent : crossings[i];
      return segment;
    });
    return { from, to, source, plug, joints, segments };
  });
}

/* ---------- the routing grid ---------- */

const START = 6;                                   // the "way in" of a first cube (no way yet, so no turn)
const probe = new Vector3(), mid = new Vector3();

/**
 * The routing grid of body `key`: its own shapes (the skin a cable lies on), everything else it keeps clear of
 * (other bodies a bit further, the ends of every cable, the floor), the free sockets on it and where its moving
 * pieces swing. Cubes are looked at when a search first needs them and kept for the next cable. Returns { route }.
 */
function skinGrid(built, key, list, ends) {
  const own = list.filter(s => s.key === key).map(s => ({ ...s, room: GAP }));
  const block = [...own, ...list.filter(s => s.key !== key).map(s => ({ ...s, room: GAP + SPARE })), ...ends];
  const box = new Box3().setFromPoints(list.flatMap(corners)).expandByScalar(1);   // cables stay near the robot
  const floor = box.min.y + 1 + GAP;
  // cubes are numbered (x · NY + y) · NZ + z from a corner two cubes outside the box (so a step off the edge of the
  // numbering lands on a cube outside the box: blocked)
  const origin = box.min.clone().subScalar(2 * CELL), size = box.getSize(new Vector3()).divideScalar(CELL).addScalar(5).floor();
  const NY = size.y, NZ = size.z, STEPS = [NY * NZ, -NY * NZ, NZ, -NZ, 1, -1];   // the six neighbours of a cube: ±x, ±y, ±z
  /** The number of the cube nearest point p. */
  const cubeAt = p => {
    const x = Math.round((p.x - origin.x) / CELL), y = Math.round((p.y - origin.y) / CELL), z = Math.round((p.z - origin.z) / CELL);
    return (Math.min(Math.max(x, 0), size.x - 1) * NY + Math.min(Math.max(y, 0), NY - 1)) * NZ + Math.min(Math.max(z, 0), NZ - 1);
  };
  /** The numbers of the cubes within r cubes of cube n (along each axis). */
  const nearby = (n, r) => {
    const out = [];
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) out.push(n + i * STEPS[0] + j * STEPS[2] + k);
    return out;
  };
  const sweeps = built.bodies.filter(b => b.parent === key && b.joint).map(b => swept(built, list, b));
  const sockets = freeSockets(built, key);
  const cubes = new Map();                         // cube number → { at, up, cost } (up: the skin's way out; null in the air) or null (blocked)
  const links = new Map();                         // cube number · 8 + way → whether the cable can go from that cube that way
  const taken = new Map();                         // where earlier cables lie: cube number → [points]
  const crowds = new Map();                        // cube number → whether an earlier cable lies there (see crowded)

  /** How far the point is from a place the cable may not be (negative: in one). */
  const room = p => Math.min(nearest(block, p, 1), p.y - floor);
  /** How far the point's cable middle is from lying on the body's skin (0: on it; more: further out); `out`: the way out. */
  const skin = (p, out) => nearest(own, p, SKIN, out);

  /** What a cube is: blocked (null), on the skin ({ at: the spot on the skin, up, cost }) or in the air ({ at, up: null, cost }). */
  function cube(n) {
    if (cubes.has(n)) return cubes.get(n);
    const centre = new Vector3(Math.floor(n / (NY * NZ)), Math.floor(n / NZ) % NY, n % NZ).multiplyScalar(CELL).add(origin);
    let result = null;
    if (box.containsPoint(centre) && room(centre) >= 0) {
      result = { at: centre, up: null, cost: AIR };
      if (skin(centre) < SKIN - GAP) {               // near the skin: pull it onto it (a few steps along the way out)
        const at = centre.clone(), up = new Vector3();
        for (let i = 0; i < 4; i++) at.addScaledVector(up, -skin(at, up));
        if (Math.abs(skin(at, up)) < 0.02 && room(at) > -0.01) {
          let cost = 1 + 0.5 * Math.max(0, up.y) + Math.max(0, up.z);   // the top and the front show the most
          if (sockets.some(s => s.distanceTo(at) < 0.5)) cost += SOCKET;
          result = { at, up, cost };
        }
      }
      if (sweeps.some(inside => inside(result.at))) result.cost *= SWEPT;
    }
    cubes.set(n, result);
    return result;
  }

  /**
   * True when the straight cable from a to b stays out of every place it may not be (a little slack allowed; with
   * slack GAP it only has to stay out of the parts themselves).
   */
  function clearLine(a, b, slack = 0.01) {
    const steps = Math.ceil(a.distanceTo(b) / 0.1);
    for (let i = 1; i < steps; i++) if (room(mid.lerpVectors(a, b, i / steps)) < -slack) return false;
    return true;
  }

  /** True when the straight cable from a to b stays on the skin all the way, and clear. */
  function hugs(a, b) {
    const steps = Math.ceil(a.distanceTo(b) / 0.1);
    for (let i = 1; i < steps; i++) if (skin(mid.lerpVectors(a, b, i / steps)) > 0.08) return false;
    return clearLine(a, b);
  }

  /** True when the cable can go from cube n along way w (to the next cube). */
  function link(n, w) {
    const k = n * 8 + w;
    if (!links.has(k)) links.set(k, clearLine(cube(n).at, cube(n + STEPS[w]).at));
    return links.get(k);
  }

  /** True when an earlier cable lies within 0.2 of cube n's spot (remembered until another cable is laid). */
  function crowded(n) {
    if (!crowds.has(n)) {
      const p = cube(n).at, m = cubeAt(p);
      crowds.set(n, nearby(m, 1).some(k => taken.get(k)?.some(t => t.distanceTo(p) < 0.2)));
    }
    return crowds.get(n);
  }

  /**
   * The cubes round point p a cable can go to straight from it (or come from): [{ n, cost }] – the next ring of cubes
   * too when none of the nearest can. From a point too near a part (a crowded port) the cable may brush past parts
   * on its way out; from a point inside one (a part covers the port) it goes anyway, to the nearest free cubes up to
   * a unit away.
   */
  function around(p) {
    const stuck = room(p) < 0;
    for (const [r, slack] of stuck ? [[1, GAP], [2, GAP], [4, GAP], [4, Infinity]] : [[1, 0.01], [2, 0.01]]) {
      const out = [];
      for (const m of nearby(cubeAt(p), r)) {
        const c = cube(m);
        if (c && clearLine(p, c.at, slack)) out.push({ n: m, cost: p.distanceTo(c.at) * c.cost });
      }
      if (out.length) return out;
    }
    return [];
  }

  /**
   * The cheapest way over the grid from point a to point b (an A* search; each step remembers the way it came in, so
   * turns can cost): a list of cube numbers, or null when there is none. A first search looks for the cheapest way
   * (nearly); when that takes too long (a big weird robot), a second one heads for the goal more eagerly. Near the
   * segment's ends (its ports) cables may lie on each other: they all leave the battery's one port.
   */
  function findWay(a, b, ports) {
    const starts = around(a), goals = new Map(around(b).map(g => [g.n, g.cost]));
    if (!starts.length || !goals.size) return null;
    for (const [eager, budget] of SEARCHES) {
      const best = new Map(), back = new Map(), done = new Set(), heap = new Heap(), GOAL = -1;
      /** Remember a way to state s (cube · 8 + way in) costing g, from state `prev`, if it is the cheapest so far. */
      const reach = (s, g, prev, at) => {
        if (g >= (best.get(s) ?? Infinity)) return;
        best.set(s, g);
        back.set(s, prev);
        heap.push(g + eager * (Math.abs(at.x - b.x) + Math.abs(at.y - b.y) + Math.abs(at.z - b.z)), s);   // the grid's way: along x, y and z
      };
      for (const { n, cost } of starts) reach(n * 8 + START, cost, null, cube(n).at);
      for (let looked = 0; heap.size && looked < budget;) {
        const s = heap.pop();
        if (done.has(s)) continue;
        done.add(s);
        looked++;
        if (s === GOAL) {
          const way = [];
          for (let t = back.get(GOAL); t !== null; t = back.get(t)) way.push(Math.floor(t / 8));
          return way.reverse();
        }
        const n = Math.floor(s / 8), came = s % 8, g = best.get(s);
        if (goals.has(n)) reach(GOAL, g + goals.get(n), s, b);
        for (let w = 0; w < 6; w++) {
          const next = cube(n + STEPS[w]);
          if (!next || !link(n, w)) continue;
          const crowd = taken.size && ports.every(e => e.distanceTo(next.at) > 0.8) && crowded(n + STEPS[w]) ? CROWD : 1;
          reach((n + STEPS[w]) * 8 + w, g + CELL * next.cost * crowd + (came !== START && came !== w ? TURN : 0), s, next.at);
        }
      }
      if (!heap.size) return null;                   // looked everywhere: there is no way
    }
    return null;
  }

  /**
   * The route of one segment, from point a (leaving along outA, leadA straight out) to point b (arriving from the side
   * backB points to, leadB straight out of it): { points, clips } (see wireRoutes). Without a way over the grid: an
   * arch round the parts (span), without clips.
   */
  function route(a, outA, leadA, b, backB, leadB) {
    const la = lead(a, outA, leadA), lb = lead(b, backB, leadB);
    const way = findWay(la, lb, [a, b]);
    if (!way) return { points: samples.slice(0, curvePoints(span(a, outA, b, backB, list), samples)).map(p => p.clone()), clips: [] };
    const nodes = [{ p: a.clone(), up: null }, { p: la, up: null }];
    for (const n of way) {
      const { at, up } = cube(n);
      if (at.distanceTo(nodes.at(-1).p) > 0.03) nodes.push({ p: at, up });
    }
    nodes.push({ p: lb, up: null }, { p: b.clone(), up: null });
    const { points, runs } = rounded(straighten(nodes), p => room(p) > -0.03);
    for (const p of points) {                          // later cables run beside this one, not on top of it
      if (p.distanceTo(a) < 0.8 || p.distanceTo(b) < 0.8) continue;
      const n = cubeAt(p);
      (taken.get(n) ?? taken.set(n, []).get(n)).push(p);
    }
    crowds.clear();
    return { points, clips: clipsOn(points, runs, a, b, skin) };
  }

  /**
   * The point `length` straight out of an end (point `from`, the way out `dir`) – or further, up to 1.5 more, while
   * that is still inside a part (a part covers the port: the cable runs straight out through it).
   */
  function lead(from, dir, length) {
    const p = from.clone().addScaledVector(dir, length);
    for (let more = 0; more < 1.5 && room(p) < -GAP; more += 0.1) p.addScaledVector(dir, 0.1);
    return room(p) < -GAP ? from.clone().addScaledVector(dir, length) : p;
  }

  /**
   * Make a way over the grid tidy: drop corners that only step along a curved surface (a small turn, and the line
   * past it still hugs the skin) or stair-step through the air, then corners that lie on a straight line. The first
   * two and last two nodes (the ports and the points straight out of them) stay.
   */
  function straighten(nodes) {
    /** How straight the cable goes on at node i: 1 straight on, 0 a right angle. */
    const turn = i => nodes[i].p.clone().sub(nodes[i - 1].p).normalize().dot(nodes[i + 1].p.clone().sub(nodes[i].p).normalize());
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 2; i < nodes.length - 2;) {
        const a = nodes[i - 1], b = nodes[i + 1];
        const shorter = a.up && b.up ? turn(i) > 0.64 && hugs(a.p, b.p) : !nodes[i].up && clearLine(a.p, b.p);
        if (shorter) nodes.splice(i, 1); else i++;
      }
    }
    for (let i = 2; i < nodes.length - 2;) {
      if (turn(i) > 0.9995) nodes.splice(i, 1); else i++;
    }
    return nodes;
  }

  return { route };
}

/**
 * Where the moving pieces under joint body `link` (and everything hanging from it) swing: a test (point → true when
 * the point is in the ring they sweep round the joint's axis).
 */
function swept(built, list, link) {
  const keys = new Set([link.key]);
  for (let more = true; more;) {                     // everything hanging from it, however deep
    more = false;
    for (const b of built.bodies) if (!keys.has(b.key) && keys.has(b.parent)) { keys.add(b.key); more = true; }
  }
  const pivot = new Vector3().setFromMatrixPosition(link.frame), axis = link.joint.axis, d = new Vector3();
  let low = Infinity, high = -Infinity, far = 0;
  for (const s of list.filter(s => keys.has(s.key))) {
    for (const corner of corners(s)) {
      d.subVectors(corner, pivot);
      const t = d.dot(axis);
      low = Math.min(low, t); high = Math.max(high, t);
      far = Math.max(far, d.addScaledVector(axis, -t).length());
    }
  }
  return p => {
    d.subVectors(p, pivot);
    const t = d.dot(axis);
    return t > low - GAP && t < high + GAP && d.addScaledVector(axis, -t).length() < far + GAP;
  };
}

/** The eight corners of the box round shape s, in robot space. */
function corners(s) {
  const { c } = s, half = c.type === 'box' ? c.size.map(v => v / 2) : c.type === 'ball' ? [c.r, c.r, c.r] : [c.r, c.h / 2 + (c.type === 'capsule' ? c.r : 0), c.r];
  return [0, 1, 2, 3, 4, 5, 6, 7].map(i => new Vector3(i & 1 ? half[0] : -half[0], i & 2 ? half[1] : -half[1], i & 4 ? half[2] : -half[2]).applyMatrix4(s.at));
}

/** Where the free sockets of the parts in body `key` are (robot space): parts may still go there, so cables stay off. */
function freeSockets(built, key) {
  const used = new Set(built.robot.parts.filter(p => p.on).map(p => `${p.on[0]}.${p.on[1]}`));
  return built.parts.flatMap(p => p.def.sockets
    .filter(s => !used.has(`${p.n}.${s.id}`) && (s.link ? `${p.n}:${s.link}` : p.group) === key)
    .map(s => new Vector3(...s.pos).applyMatrix4(p.matrix)));
}

/**
 * Round a cable's corners (nodes: { p, up }) into bends: small ones (BEND) on the skin, wider ones (SWING) in the air –
 * smaller where the runs are short, or where the bend would cut into a part (`clear`: a test of a point).
 * Returns { points, runs }: the cable's middle line, and its straight runs [{ from, to, onSkin }] (point numbers;
 * onSkin: whether the run lies on the skin).
 */
function rounded(nodes, clear) {
  const points = [nodes[0].p.clone()], runs = [];
  for (let i = 1; i < nodes.length - 1; i++) {
    const a = nodes[i - 1].p, c = nodes[i].p, b = nodes[i + 1].p;
    const inDir = c.clone().sub(a).normalize(), outDir = b.clone().sub(c).normalize();
    const angle = Math.acos(Math.max(-1, Math.min(1, inDir.dot(outDir))));
    let bend = [];
    for (let radius = nodes[i].up ? BEND : SWING; radius > 0.02; radius /= 2) {
      const cut = Math.min(radius * Math.tan(angle / 2), 0.5 * c.distanceTo(a), 0.5 * c.distanceTo(b));
      const t1 = c.clone().addScaledVector(inDir, -cut), t2 = c.clone().addScaledVector(outDir, cut), n = Math.max(1, Math.ceil(angle / (Math.PI / 8)));
      bend = Array.from({ length: n + 1 }, (_, k) => {         // a round bend (a curve pulled towards the corner)
        const t = k / n;
        return t1.clone().multiplyScalar((1 - t) ** 2).addScaledVector(c, 2 * t * (1 - t)).addScaledVector(t2, t * t);
      });
      if (bend.every(clear)) break;
      bend = [c.clone()];                                // no room for a bend here: a sharp corner
    }
    const from = points.length - 1;
    put(points, bend[0]);
    runs.push({ from, to: points.length - 1, onSkin: Boolean(nodes[i - 1].up && nodes[i].up) });
    for (const p of bend.slice(1)) put(points, p);
  }
  runs.push({ from: points.length - 1, to: points.length, onSkin: Boolean(nodes.at(-2).up && nodes.at(-1).up) });
  points.push(nodes.at(-1).p.clone());
  return { points, runs };
}

/** Add point p to the end of a line of points, unless it is the same as the last one. */
function put(points, p) {
  if (p.distanceTo(points.at(-1)) > 0.001) points.push(p);
}

/**
 * Where clips hold a cable (points: its middle line; runs: its straight runs, see rounded): on each run on the skin
 * at least 0.6 long, one near each end (by its bends) and more between them, at most CLIPS apart; a run under 1.2
 * gets one in its middle. None by the ports (a and b: the plug holds it there), nearer than 0.6 to the last, or where
 * the cable isn't lying on the skin (skin(p, out): how far point p is from lying on it, and the way out of it).
 */
function clipsOn(points, runs, a, b, skin) {
  const clips = [];
  for (const { from, to, onSkin } of runs) {
    const start = points[from], length = start.distanceTo(points[to]);
    if (!onSkin || length < 0.6) continue;
    const along = points[to].clone().sub(start).normalize();
    const spots = [];
    if (length < 1.2) spots.push(length / 2);
    else for (let k = 0, gaps = Math.ceil((length - 0.6) / CLIPS); k <= gaps; k++) spots.push(0.3 + (length - 0.6) * k / gaps);
    for (const s of spots) {
      const pos = start.clone().addScaledVector(along, s), up = new Vector3();
      if (pos.distanceTo(a) < 0.6 || pos.distanceTo(b) < 0.6 || (clips.length && clips.at(-1).pos.distanceTo(pos) < 0.6)) continue;
      if (Math.abs(skin(pos, up)) > 0.02 || Math.abs(up.dot(along)) > 0.1) continue;   // not lying on it here, or the skin turns away
      clips.push({ pos, along, up: up.addScaledVector(along, -up.dot(along)).normalize(), at: from });
    }
  }
  return clips;
}

/** A small binary heap of values by priority, lowest first; equal priorities come out in the order they went in. */
class Heap {
  /** An empty heap. */
  constructor() { this.items = []; this.order = 0; }
  /** How many values are in it. */
  get size() { return this.items.length; }
  /** Put a value in with this priority. */
  push(priority, value) {
    const items = this.items, item = [priority, this.order++, value];
    let i = items.length;
    items.push(item);
    while (i > 0 && before(item, items[(i - 1) >> 1])) { items[i] = items[(i - 1) >> 1]; i = (i - 1) >> 1; }
    items[i] = item;
  }
  /** Take out the value with the lowest priority. */
  pop() {
    const items = this.items, top = items[0], last = items.pop();
    if (items.length) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = l < items.length && before(items[l], last) ? l : -1;
        if (r < items.length && before(items[r], m < 0 ? last : items[l])) m = r;
        if (m < 0) break;
        items[i] = items[m]; i = m;
      }
      items[i] = last;
    }
    return top[2];
  }
}
/** True when heap item a comes out before item b (lower priority, or the same and put in earlier). */
const before = (a, b) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);

/** The points of a cable's middle line with more put in along its long straight runs, at most `step` apart (for checks). */
export function densify(points, step) {
  const out = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const n = Math.ceil(points[i].distanceTo(points[i - 1]) / step);
    for (let k = 1; k <= n; k++) out.push(points[i - 1].clone().lerp(points[i], k / n));
  }
  return out;
}

/**
 * The middle line of a route's last segment with its plug pulled out of the port (an unplugged wire): the cable keeps
 * its way up to its last clip, then hangs in a soft curve to the plug, PULLED out of its port.
 */
export function unpluggedPoints(route) {
  const { points, clips } = route.segments.at(-1), { pos, dir } = route.plug, clip = clips.at(-1);
  const kept = clip ? [...points.slice(0, clip.at + 1), clip.pos] : points.slice(0, 2);
  const from = kept.at(-1), way = from.clone().sub(kept.at(-2)).normalize(), to = pos.clone().addScaledVector(dir, PULLED);
  const reach = from.distanceTo(to), out = [], n = Math.max(8, Math.ceil(reach / 0.15));
  for (let k = 1; k <= n; k++) {                    // a smooth curve leaving along the cable, arriving straight down into the plug
    const t = k / n, h00 = 2 * t ** 3 - 3 * t ** 2 + 1, h10 = t ** 3 - 2 * t ** 2 + t, h01 = -2 * t ** 3 + 3 * t ** 2, h11 = t ** 3 - t ** 2;
    out.push(from.clone().multiplyScalar(h00).addScaledVector(way, h10 * reach).addScaledVector(to, h01).addScaledVector(dir, -h11 * reach));
  }
  return [...kept, ...out];
}

/* ---------- a cable laid by hand (and a segment the grid found no way for) ---------- */

const STEP = 0.1;                                    // how finely a way out of the robot is felt for (units)
const ways = Array.from({ length: 8 }, () => new Vector3()), upward = new Vector3(), side = new Vector3();

/**
 * Move a point that lies in the robot out of it, at right angles to the way the cable runs there (`along`, a unit
 * vector): it feels along eight directions round the cable – up, down, both sides and between them – for the
 * nearest spot ROOM clear of every part, where going over the top counts as a bit nearer and going underneath as
 * UNDER further (cables go over things, not under them). Returns the new point, or null when there is no way out
 * within 4 units.
 */
function pushOut(list, point, along) {
  const ref = Math.abs(along.y) < 0.9 ? UP : ACROSS;                    // "up" as seen from the cable (across a standing one)
  upward.copy(ref).addScaledVector(along, -along.dot(ref)).normalize();
  side.crossVectors(along, upward);
  ways.forEach((way, i) => way.copy(upward).multiplyScalar(Math.cos(i * Math.PI / 4)).addScaledVector(side, Math.sin(i * Math.PI / 4)));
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
 * Control points from point a (leaving along outA) to point b (arriving from the side backB points to): straight
 * out of both ends, and an arch in between when they are far apart (a cable being laid by hand). With the robot's
 * shapes (`list`, from solids()) the curve is taken round them: the straight runs reach further out when a part sits
 * right in front of a port, and bends are added where the curve would pass through a part (see aroundRobot).
 */
export function span(a, outA, b, backB, list = []) {
  const la = lead(list, a, outA), lb = lead(list, b, backB);
  const gap = la.distanceTo(lb);
  if (gap < LEAD) return aroundRobot(list, [a.clone(), la, lb, b.clone()]);
  const top = la.clone().add(lb).multiplyScalar(0.5);
  top.y += LIFT * gap;
  return aroundRobot(list, [a.clone(), la, top, lb, b.clone()]);
}

/**
 * The point in front of a port (or joint crossing) where the cable may start to bend: LEAD out along `dir`, or
 * further while that is still inside the robot (a part right in front of the port) – up to 2 units more.
 */
function lead(list, from, dir) {
  const p = from.clone().addScaledVector(dir, LEAD);
  for (let more = 0; more < 8 && list.some(s => within(s, p, RADIUS)); more++) p.addScaledVector(dir, 0.25);
  return list.some(s => within(s, p, RADIUS)) ? from.clone().addScaledVector(dir, LEAD) : p;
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
  for (const p of points.slice(2, -2)) if (list.some(s => within(s, p, RADIUS))) p.copy(pushOut(list, p, along) ?? p);   // the arch's top first: out of any part
  for (let bends = 0; bends < DETOURS; bends++) {
    const n = curvePoints(points, samples);
    // each curve point: next to an end (where it plugs in), inside the robot, or out in the open
    const where = samples.slice(0, n).map(p => (p.distanceTo(a) < PORT_ZONE || p.distanceTo(b) < PORT_ZONE ? END : list.some(s => within(s, p, RADIUS)) ? IN : OUT));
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
