// @ts-check
/* ---------------------------------------------------------------
   Where a robot's power wires run (no drawing here, so tests and the
   validator can use it; src/gfx/cable.js draws them).

   What is drawn is one cable per plug (src/parts/drive.js plugsOf: a
   side of wheels is one plug, however many saved wires it stands for)
   and the Y-cable of every side: a short link from the side's plug
   wheel to each of its other wheels (linksOf). A link leaves the back
   of the plug wheel's plug, the way the battery's cable does, so the
   two part there like the arms of a Y.
   A cable runs from the source's gold port to the powered part's port.
   Each port says which way the cable leaves it (portDir; a part with
   more glands takes it in one its plug fits in, facing up or back: see
   robot.js portAt). If the
   two ends sit on different moving pieces (the claw on a servo arm),
   the cable crosses every joint in between at the joint's pivot, on
   its axis: it dives into the seam between the turning disk and the
   part's body and comes out of the seam on the other side, the way
   real robot arms carry their cables through hollow joints. That
   splits the cable into segments, one per rigid group: each segment
   moves with its own body, so the cable bends (hidden) in the joint
   and never has to be worked out again while the robot moves; and no
   cable has to cross the space a moving piece swings through.

   Cable management (the owner: "no loose spaghetti"): a segment runs
   straight out of its port, then down onto the skin of its own body
   and along it, a hair off the surface, turning corners in small
   round bends, and small clips hold it down about every 1.3 units.
   The way is found on a grid of little cubes round the body (see
   skinGrid): cubes near the body's skin are pulled onto it, cubes in
   the air cost three times as much, every turn costs a little (so
   runs are long and straight, like tidy wiring), the top and the
   front cost more than the back, sides and underside, a cube over a
   free socket costs more, and a no-go place costs very much more: a
   part's face or a tool's working end (the parts say where: keepClear)
   and where a moving piece swings. Cables that leave the same port
   (or come out of the same joint) run together as a loom: its way is
   found first, branching like a tree, each cable leaving the bundle
   where its own end is nearest; then the cables are laid along it
   side by side (see loom). Other bodies (they move) and the plugs and
   sleeves of every cable are kept clear of.
   (A later lesson could add cable channels under the armour plates:
   cubes inside a plate that cost less than its skin.)

   Everything is in robot space at rest (all group frames are plain
   shifts, see robot.js), so the same numbers work for every body.
   --------------------------------------------------------------- */
import { Vector3, Matrix4, Quaternion, Box3, CatmullRomCurve3 } from 'three/webgpu';
import { shapeMatrix } from './robot.js';
import { plugsOf, linksOf } from './drive.js';

export const RADIUS = 0.12;    // the cable's thickness (radius; units: 1 = 10 cm)
// what is drawn round the cable's ends (src/gfx/cable.js draws them; the routing keeps clear of them)
export const SLEEVE = { r: 0.22, h: 0.34 };          // the brass sleeve on the power source's port (centred on the port)
export const PLUG = { r: 0.2, h: 0.44, in: 0.18 };   // the plug in a part's port (its middle `in` out of the port)
// the Y-cable's brass splitter: a sleeve over the back of a side's plug, this far out of the port (its middle) – the
// battery's cable and the side's links leave it together
export const SPLIT = PLUG.in + PLUG.h / 2 + SLEEVE.h / 2 - 0.05;
export const GAP = RADIUS + 0.03;  // a cable on a surface: its middle this far off the skin (it lies on it, a hair off)

const CELL = 0.25;             // the size of the routing grid's cubes
const SKIN = GAP + 2.4 * CELL; // a cube this near its body's skin is pulled onto it
const SPARE = 0.1;             // other bodies move: they are kept this much further away
const AIR = 3;                 // a cube of cable in the air costs this much more than one on the skin
const TURN = 0.4;              // a turn costs as much as this much more cable (long straight runs look tidy)
const KEEP_OFF = 12;           // a cube in a no-go place (a face, a tool's working end, a moving piece's swing) costs this many times more
const CROWD = 3;               // a cube on top of another cable (of another loom, or one of its own laid before it) costs this many times more
const RIDE = 0.3;              // riding along a loom (instead of a way of its own) costs this share of its length
const LANE = 0.35;             // a cable laid along a loom keeps this near the loom's way (see loom): beside a cable on it
                               // (two radii off) with a little to spare – not so wide that it wanders off the bundle
const TIGHT = 2;               // running on out of a tight place (brushing past parts) costs this many times as much as air
const DETOUR = 1.6;            // a few corners this many times longer than the straight run past them are a detour (see straighten)
const SOCKET = 1.5;            // a cube over a free socket costs this much more (parts go there)
const CREASE = 0.6;            // a cube in a crease (where two shapes meet: the cable tucks into the corner) costs this much
const MARGIN = 0.2;            // a moving piece's swing reaches this much further round (radians) than its limits
const LEAVE = 1.5;             // this near its ends a no-go place costs only NEAR_OFF times more (getting out of one its end lies in)
const NEAR_OFF = 2;
const RADIAL = 16;             // the ways a cable may come out of a joint's seam, round its axis
const BEND = 0.2;              // the radius of a cable's bends on the skin
const SWING = 0.4;             // the radius of its bends in the air (out of a plug, down onto the skin)
const LEADS = { source: SLEEVE.h / 2 + 0.1, plug: PLUG.in + PLUG.h / 2 + 0.05, split: SPLIT + SLEEVE.h / 2 + 0.05, joint: 0.3 };   // straight out of each end
const CLIPS = 1.3;             // clips at most this far apart along a run on the skin
// the searches for a cable's way (see findWay): how eagerly each heads for the goal, and how many grid cubes it may
// look at before it gives up (after the last: an arch round the parts, see span)
const SEARCHES = [[2.2, 6000], [8, 12000]];

const LEAD = 0.5;              // the loose cable (span): how far it runs straight out of a port before it bends
const LIFT = 0.2;              // how much a long span arches up (share of its length), so cables hug over things
const PULLED = 0.8;            // an unplugged plug hangs this far out of its port
const ROOM = 0.5;              // a bend that takes a cable round a part keeps this far off its skin
export const PORT_ZONE = 0.35; // this close to its two ports a cable may touch the parts (it plugs in there)
const DETOURS = 8;             // at most this many bends are added to one segment to take it round the robot
const UNDER = 1;               // leaving a part through its bottom counts as this much further (cables go over, not under)
export const SPAN_SAMPLES = 6;  // curve points per span between two control points
export const MAX_POINTS = 5 + DETOURS;   // control points of one segment, at most

/** The port of placed part p in robot space: { pos, dir, key } (key = the rigid group the part belongs to). */
const portOf = p => ({ pos: p.port.pos.clone(), dir: p.port.dir.clone(), key: p.group });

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
  const e = s.inverse.elements, { x: px, y: py, z: pz } = point;   // (an affine matrix: no need for applyMatrix4's divide)
  q.set(e[0] * px + e[4] * py + e[8] * pz + e[12], e[1] * px + e[5] * py + e[9] * pz + e[13], e[2] * px + e[6] * py + e[10] * pz + e[14]);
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
 * How deep a point lies inside the robot's collider shapes padded by `pad` (0: clear of them all), with the way straight
 * out of the nearest one written into `out` (a cape's cloth drapes over them: hangClear in src/parts/build.js).
 * @param {Built} built
 * @param {Vector3} point
 * @param {number} pad
 * @param {Vector3} out
 */
export const depthIn = (built, point, pad, out) => Math.max(0, pad - nearest(solids(built), point, pad, out));

/**
 * True when a cable can't run straight out of a port (`end`: { pos, dir }) of a built robot: where it starts to bend,
 * just past its plug, it would lie in a part or closer to one than its own thickness – a part stands right in front –
 * or in a no-go place (a brain's face, a tool's working end: noGoZones).
 */
export function leadBlocked(built, end) {
  const lead = end.pos.clone().addScaledVector(end.dir, LEADS.plug);
  return insideRobot(built, lead, RADIUS) || noGoZones(built).some(z => within(z, lead, RADIUS));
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

/**
 * A list of shapes sorted by where they are, for nearest(): a function from a point to the shapes that may lie within
 * `limit` of it (those near the 1-unit cube the point is in), worked out once per cube.
 */
function byPlace(list, limit) {
  const cells = new Map(), mid = new Vector3();
  return p => {
    const x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z), key = ((x + 512) * 1024 + y + 512) * 1024 + z + 512;
    if (!cells.has(key)) {
      mid.set(x + 0.5, y + 0.5, z + 0.5);
      cells.set(key, list.filter(s => mid.distanceTo(s.centre) - s.reach - s.room < limit + Math.sqrt(3) / 2));
    }
    return cells.get(key);
  };
}

const UP = new Vector3(0, 1, 0), ACROSS = new Vector3(1, 0, 0);

/** A cylinder (see solid) of radius r and length h standing along dir, its middle `shift` out from pos along dir. */
function stub(pos, dir, r, h, shift) {
  const at = new Matrix4().compose(pos.clone().addScaledVector(dir, shift), new Quaternion().setFromUnitVectors(UP, dir), new Vector3(1, 1, 1));
  return solid({ type: 'cylinder', r, h }, at, null, GAP);
}

/** RADIAL directions at right angles to a joint's axis, evenly round it: the ways a cable may leave its crossing. */
function radial(axis) {
  const first = new Vector3().crossVectors(axis, Math.abs(axis.y) < 0.9 ? UP : ACROSS).normalize();
  return Array.from({ length: RADIAL }, (_, i) => first.clone().applyAxisAngle(axis, (i * 2 * Math.PI) / RADIAL));
}

const zonesOf = new WeakMap();                // per built robot: its no-go zones (see noGoZones)
/**
 * The no-go zones of a built robot: the places its parts keep clear of cables (their `keepClear` shapes: a face, a
 * tool's working end), as shapes ready for point tests (see solid). Made once per built robot.
 */
function noGoZones(built) {
  if (!zonesOf.has(built)) {
    zonesOf.set(built, built.parts.flatMap(p => (p.def.keepClear ?? []).map(c => solid(c, p.matrix.clone().multiply(shapeMatrix(c)), p.group))));
  }
  return zonesOf.get(built);
}

/**
 * A test of whether a cable lying at point p in body `key` would be somewhere it must not be: in a no-go zone of any
 * part (a face, a tool's working end) or where a moving piece hanging from this body swings. (The router may still
 * pass one when there is no other way; the tests check that it doesn't.)
 */
export function offLimits(built, key) {
  const zones = noGoZones(built), list = solids(built);
  const sweeps = built.bodies.filter(b => b.parent === key && b.joint).map(b => swept(built, list, b));
  return p => zones.some(z => within(z, p, GAP)) || sweeps.some(inside => inside(p));
}

/**
 * The route of every cable of a built robot (from buildRobot): first one per plug (plugsOf), then the Y-cable links
 * (linksOf). For each: { from, to, link, wires, members, segments, source, plug, joints } – link: true for a Y-cable
 * link (from = the plug wheel; it has no plug of its own to pull), wires: the numbers of the saved wires a plug stands
 * for (none for a link), members: the parts it feeds (a side's wheels, or just `to`). segments: [{ key, points, clips }] – one per rigid group the cable passes: `points`, the cable's middle
 * line in robot space (straight runs and small round bends, from the first end to the last); `clips`: where clips
 * hold it, [{ pos, along, up, at }] (along: the way the cable runs, up: out of the surface, at: the number of the
 * point the clip's run starts at). The last segment ends in the plug. source and plug: { pos, dir, key } (the
 * ports); joints: [{ pos, axis, key }] where the cable crosses a joint (its pivot: from there the cable runs hidden in
 * the joint to the seam it comes out of). The same robot always gets the very same routes, so the last few are
 * remembered (the shop and the test hall build the same robot; painting and undo build it again): don't change what
 * comes back.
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

/**
 * Work out the routes of every cable of a built robot (see wireRoutes). Each cable is cut into segments, one per body it
 * passes; the segments in one body that start at the same end (the battery's port, or a joint's seam) are laid
 * together as one loom (see skinGrid's loom) – the looms of the cables crossing the most joints first.
 */
function findRoutes(built) {
  const part = n => built.parts.find(p => p.n === n);          // the placed part numbered n
  const bodies = new Map(built.bodies.map(b => [b.key, b])), list = solids(built);
  const cables = [
    ...plugsOf(built.robot).map(({ from, to, members, wires }) => ({ from, to, members, wires, link: false })),
    ...linksOf(built.robot).map(({ from, to }) => ({ from, to, members: [to], wires: [], link: true })),
  ];
  const plans = cables.map(({ from, to, link }) => {
    const source = portOf(part(from)), plug = portOf(part(to));
    // the groups between the two ends: up from the source to the shared group, then down to the plug's group
    const up = upPath(bodies, source.key), down = upPath(bodies, plug.key);
    const shared = up.find(k => down.includes(k));
    const keys = [...up.slice(0, up.indexOf(shared)), ...down.slice(0, down.indexOf(shared)).reverse()];
    return { from, to, link, source, plug, keys, up };
  });
  // the order the looms are laid in: that of the cables across the most joints first, then the longest
  const order = plans.map((_, i) => i).sort((a, b) => plans[b].keys.length - plans[a].keys.length
    || plans[b].source.pos.distanceTo(plans[b].plug.pos) - plans[a].source.pos.distanceTo(plans[a].plug.pos) || a - b);
  // what is drawn at the cables' ends – a sleeve on a source's port, a plug in a part's, with the splitter on the back
  // of a side's plug (where its links start): every cable keeps clear of all of them, each drawn piece counted once
  const splits = new Set(plans.filter(p => p.link).map(p => p.from)), pieces = new Map();
  /** How far straight out of part n's port its cables run: past its plug – and its splitter, on a side's plug wheel. */
  const leadOf = n => (splits.has(n) ? LEADS.split : LEADS.plug);
  /** The plug (and splitter) in part n's port (end: its port), kept clear of (as thick as the plug: the splitter is a hair wider). */
  const plugged = (n, end) => {
    const reach = splits.has(n) ? SPLIT + SLEEVE.h / 2 : PLUG.in + PLUG.h / 2;
    pieces.set(`plug ${n}`, stub(end.pos, end.dir, PLUG.r, reach, reach / 2));
  };
  for (const { from, to, link, source, plug } of plans) {
    if (link) plugged(from, source); else pieces.set(`sleeve ${from}`, stub(source.pos, source.dir, SLEEVE.r, SLEEVE.h, 0));
    plugged(to, plug);
  }
  const ends = [...pieces.values()];
  const grids = new Map();                                       // one routing grid per body, made when first needed
  /** The routing grid of body `key`. */
  const gridOf = key => grids.get(key) ?? grids.set(key, skinGrid(built, key, list, ends)).get(key);
  const used = new Map();                                        // joint key + body key → the ways out of its seam looms use there
  /** A port as one end of a segment (id: which end it is): the cable leaves it straight out along its way out. */
  const port = (s, length, id) => ({ id, pos: s.pos, ways: [s.dir], length, port: true, seam: null, took: () => {} });
  /**
   * Joint `key`'s seam as one end of a segment in body `body`: the cable comes out of it at right angles to the axis,
   * whichever way suits that another loom doesn't use there already (from inside the parts: hidden).
   */
  const joint = (key, body) => {
    const link = bodies.get(key), busy = used.get(`${key} ${body}`) ?? used.set(`${key} ${body}`, new Set()).get(`${key} ${body}`);
    const all = radial(link.joint.axis), free = all.filter((_, i) => !busy.has(i));
    return {
      id: `joint ${key}`, pos: new Vector3().setFromMatrixPosition(link.frame), ways: free.length ? free : all,
      length: LEADS.joint, port: false, seam: link.joint.axis, took: way => busy.add(all.indexOf(way)),
    };
  };
  // each cable's segments: the body it lies in and its two ends (made when its loom is laid: a seam's free ways change)
  const segments = plans.map(({ from, to, link, source, plug, keys, up }) => {
    // each segment moves with the group it lies in: crossing a joint on the way up leads to its parent group,
    // on the way down into the joint's own group (its pivot stays put in both); a link comes out of the splitter
    const id = `${link ? 'link' : 'port'} ${from}`;
    let key = source.key, start = { id, make: () => port(source, link ? leadOf(from) : LEADS.source, id) };
    const out = keys.map(k => {
      const next = up.includes(k) ? bodies.get(k).parent : k, body = key;
      const segment = { key, start, finish: { id: `joint ${k}`, make: () => joint(k, body) } };
      key = next;
      start = { id: `joint ${k}`, make: () => joint(k, next) };
      return segment;
    });
    return [...out, { key, start, finish: { id: `plug ${to}`, make: () => port(plug, leadOf(to), `plug ${to}`) } }];
  });
  const routes = plans.map(({ source, plug, keys }, i) => ({ ...cables[i], source, plug, joints: keys.map(k => ({
    pos: new Vector3().setFromMatrixPosition(bodies.get(k).frame), axis: bodies.get(k).joint.axis, key: k,
  })), segments: [] }));
  const laid = new Set();
  for (const i of order) {
    for (const { key, start } of segments[i]) {
      if (laid.has(`${key} ${start.id}`)) continue;
      laid.add(`${key} ${start.id}`);
      // the loom: every segment in this body from the same end, in the order the cables are laid
      const members = order.flatMap(j => segments[j].map((s, k) => ({ j, k, s })).filter(({ s }) => s.key === key && s.start.id === start.id));
      const finishes = new Map(members.map(({ s }) => [s.finish.id, s.finish]));
      const made = new Map([...finishes].map(([id, f]) => [id, f.make()]));
      const lines = gridOf(key).loom(start.make(), members.map(({ s }) => made.get(s.finish.id)));
      members.forEach(({ j, k }, m) => { routes[j].segments[k] = { key, ...lines[m] }; });
    }
  }
  return routes;
}

/* ---------- the routing grid ---------- */

const START = 6;                                   // the "way in" of a first cube (no way yet, so no turn)
const OPEN = [[1, 0.01], [2, 0.01]];               // from a point with room: the cubes this many away, reached this cleanly (see around)
const WAY_OUT = 3;                                 // a cable runs at most this far straight on out of a tight place (see waysOut)
const WAYS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(w => new Vector3(...w));   // the grid's six ways
const probe = new Vector3(), mid = new Vector3();

/**
 * The routing grid of body `key`: its own shapes (the skin a cable lies on), everything else it keeps clear of
 * (other bodies a bit further, the ends of every cable, the floor), the free sockets on it and where its moving
 * pieces swing. Cubes are looked at when a search first needs them and kept for the next cable. Returns { route }.
 */
function skinGrid(built, key, list, ends) {
  const own = list.filter(s => s.key === key).map(s => ({ ...s, room: GAP }));
  const block = [...own, ...list.filter(s => s.key !== key).map(s => ({ ...s, room: GAP + SPARE })), ...ends];
  const blocks = byPlace(block, 1), skins = byPlace(own, SKIN);   // the shapes near a point (see room and skin)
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
  const off = offLimits(built, key);
  const sockets = freeSockets(built, key);
  const cubes = new Map();                         // cube number → { at, up, cost, off } (up: the skin's way out, null in the air; off: in a no-go place) or null (blocked)
  const links = new Map();                         // cube number · 8 + way → whether the cable can go from that cube that way
  const gaps = new Map();                          // cube number · 8 + way → how much of that step hangs in the air (see hangs)
  const taken = points();                          // where the cables of earlier looms lie
  const crowds = new Map();                        // cube number → whether such a cable lies there (see crowded)

  /** How far the point is from a place the cable may not be (negative: in one). */
  const room = p => Math.min(nearest(blocks(p), p, 1), p.y - floor);
  /** How far the point's cable middle is from lying on the body's skin (0: on it; more: further out); `out`: the way out. */
  const skin = (p, out) => nearest(skins(p), p, SKIN, out);

  /**
   * What a cube is: blocked (null), on the skin ({ at: the spot on the skin, up, cost, clear }) or in the air ({ at, up:
   * null, cost, clear }) – clear: how far its spot is from a place the cable may not be (see room); off: true when it
   * lies in a no-go place (its cost KEEP_OFF times more).
   */
  function cube(n) {
    if (cubes.has(n)) return cubes.get(n);
    const centre = new Vector3(Math.floor(n / (NY * NZ)), Math.floor(n / NZ) % NY, n % NZ).multiplyScalar(CELL).add(origin);
    let result = null;
    if (box.containsPoint(centre) && room(centre) >= 0) {
      result = { at: centre, up: null, cost: AIR, clear: room(centre) };
      if (skin(centre) < SKIN - GAP) {               // near the skin: pull it onto it (a few steps along the way out)
        const at = centre.clone(), up = new Vector3();
        for (let i = 0; i < 4; i++) at.addScaledVector(up, -skin(at, up));
        if (Math.abs(skin(at, up)) < 0.02 && room(at) > -0.01) {
          let cost = 1 + Math.max(0, up.y) + Math.max(0, up.z);   // the top and the front show the most
          if (own.filter(s => within(s, at, GAP + 0.08)).length > 1) cost *= CREASE;   // tucked into a corner between two shapes
          if (sockets.some(s => s.distanceTo(at) < 0.5)) cost += SOCKET;
          result = { at, up, cost, clear: room(at) };
        }
      }
      if (off(result.at)) Object.assign(result, { cost: result.cost * KEEP_OFF, off: true });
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

  /** True when the straight cable from a to b stays out of the no-go places (or starts or ends in one anyway). */
  function calm(a, b) {
    if (off(a) || off(b)) return true;
    const steps = Math.ceil(a.distanceTo(b) / 0.1);
    for (let i = 1; i < steps; i++) if (off(mid.lerpVectors(a, b, i / steps))) return false;
    return true;
  }

  /** True when the straight cable from a to b stays on the skin all the way, and clear. */
  function hugs(a, b) {
    const steps = Math.ceil(a.distanceTo(b) / 0.1);
    for (let i = 1; i < steps; i++) if (skin(mid.lerpVectors(a, b, i / steps)) > 0.08) return false;
    return clearLine(a, b) && calm(a, b);
  }

  /** True when the cable can go from cube n along way w (to the next cube). */
  function link(n, w) {
    const k = n * 8 + w;
    if (!links.has(k)) {
      // (no point of a line is nearer a part than its ends' room allow: when that is enough, it is clear)
      const a = cube(n), b = cube(n + STEPS[w]);
      links.set(k, a.clear + b.clear - a.at.distanceTo(b.at) >= -0.02 || clearLine(a.at, b.at));
    }
    return links.get(k);
  }

  /**
   * How much of the cable from cube n's spot to the next one's along way w hangs in the air, more than a step along the
   * skin: two cubes side by side pulled onto different shapes (the corner of one, the face of the other) have spots far
   * apart, and the cable between them is off the skin (in its middle it stands off it twice as far as a cable lying on
   * it) – the part of it beyond one cube's length costs as air. 0 for a step that lies on the skin.
   */
  function hangs(n, w) {
    const k = n * 8 + w;
    if (!gaps.has(k)) {
      const a = cube(n).at, b = cube(n + STEPS[w]).at, far = a.distanceTo(b) - CELL;
      gaps.set(k, far > 0 && skin(mid.lerpVectors(a, b, 0.5)) > GAP ? far : 0);
    }
    return gaps.get(k);
  }

  /**
   * True when a cable of an earlier loom lies at cube n's spot (within 0.2: the cable would lie on top of it).
   * Remembered until another loom is laid.
   */
  function crowded(n) {
    if (!crowds.has(n)) crowds.set(n, Boolean(taken.near(cube(n).at, 0.2)));
    return crowds.get(n);
  }

  /** A set of points that finds quickly the one nearest a spot (sorted by the cube they are in): { add, near, size }. */
  function points() {
    const by = new Map();
    return {
      size: 0,
      /** Put point p in. */
      add(p) {
        const n = cubeAt(p);
        (by.get(n) ?? by.set(n, []).get(n)).push(p);
        this.size++;
      },
      /** The point nearest point p, if one lies within r of it (else null). */
      near(p, r) {
        let best = null;
        for (const k of nearby(cubeAt(p), Math.ceil(r / CELL))) for (const t of by.get(k) ?? []) if (t.distanceTo(p) < r) { r = t.distanceTo(p); best = t; }
        return best;
      },
    };
  }

  /** The cubes within r cubes of point p that a straight cable from p reaches (see clearLine for the slack): [{ n, cost }]. */
  function reached(p, r, slack) {
    const out = [];
    for (const m of nearby(cubeAt(p), r)) {
      const c = cube(m);
      if (c && clearLine(p, c.at, slack)) out.push({ n: m, cost: p.distanceTo(c.at) * (c.off ? (c.cost * NEAR_OFF) / KEEP_OFF : c.cost) });   // at an end, in a no-go place: it can't help it
    }
    return out;
  }

  /**
   * The ways out of a tight place (point p in a gap too narrow for the grid's cubes, like the slot between two wheels):
   * the cable runs straight on along each of the grid's six ways for as long as it only brushes past the parts, up to
   * WAY_OUT far, to the first spot with room (`via`), and from there to the cubes round that: [{ n, cost, via }].
   */
  function waysOut(p) {
    const out = [];
    for (const way of WAYS) {
      for (let d = 0.1; d <= WAY_OUT; d += 0.1) {
        const via = p.clone().addScaledVector(way, d), space = room(via);
        if (space < -GAP) break;                       // a part in the way
        if (space < 0) continue;                       // still in the tight place
        for (const [r, slack] of OPEN) {
          const cubes = reached(via, r, slack);
          if (!cubes.length) continue;
          out.push(...cubes.map(c => ({ n: c.n, cost: d * AIR * TIGHT + c.cost, via })));
          break;
        }
        break;
      }
    }
    return out;
  }

  /**
   * The cubes round point p a cable can go to straight from it (or come from): [{ n, cost, via }] – the next ring of
   * cubes too when none of the nearest can. From a point too near a part (a crowded port) the cable may brush past
   * parts on its way out, or run straight on out of a tight place first (via: where it comes out, see waysOut); from a
   * point inside a part (a part covers the port) it goes anyway, to the nearest free cubes up to a unit away.
   */
  function around(p) {
    if (!arounds.has(p)) arounds.set(p, nearCubes(p));
    return arounds.get(p);
  }
  const arounds = new WeakMap();                   // point → the cubes round it (see around): a loom asks again for its ends

  /** The cubes round point p a cable can go to straight from it (see around). */
  function nearCubes(p) {
    const stuck = room(p) < 0;
    for (const [r, slack] of stuck ? [[1, GAP], [2, GAP], [4, GAP]] : OPEN) {
      const out = reached(p, r, slack);
      if (out.length) return out;
    }
    if (!stuck) return [];
    const out = waysOut(p);
    return out.length ? out : reached(p, 4, Infinity);
  }

  /**
   * The cheapest way over the grid from one of `froms` to one of `tos` (each { p, cost }: a point and how much more it
   * costs to start or end there – or { n, cost }: a cube to start or end at; an A* search, each step
   * remembers the way it came in, so turns can cost): { way (a list of cube numbers), from, to (which of them), vias
   * (where the cable comes out of a tight place at each end, see around; else undefined) }, or null when there is
   * none. It heads for the nearest of the points `aims`. With `lane` ({ inside, on }: tests of a cube) it keeps to the
   * cubes inside a loom, and lying on a cable of the loom costs more there (see loom). A first search looks for the
   * cheapest way (nearly); when that takes too long (a big weird robot), a second one heads for the goal more
   * eagerly. Near the ports (`ports`)
   * cables may lie on each other: they all leave the battery's one port. Elsewhere a cable on top of another loom's
   * costs more. Near the segment's ends (`ends`) a no-go place costs only a little more: a port (or a joint's seam)
   * that lies in one can't help it, and the cable gets out of it the shortest way.
   */
  function findWay(froms, tos, ports, ends, aims, lane) {
    const goals = new Map();                         // cube number → { cost, to, via } (the cheapest way on to a goal point)
    tos.forEach(({ p, n: cube, cost: extra }, to) => {
      for (const { n, cost, via } of p ? around(p) : [{ n: cube, cost: 0 }]) if (cost + extra < (goals.get(n)?.cost ?? Infinity)) goals.set(n, { cost: cost + extra, to, via });
    });
    const starts = froms.flatMap(({ p, n, cost: extra }, from) => (p ? around(p) : [{ n, cost: 0 }]).map(s => ({ ...s, cost: s.cost + extra, from })));
    if (!starts.length || !goals.size) return null;
    /** How far point at is from the nearest aim, along the grid's ways (along x, y and z). */
    const toGo = at => {
      let near = Infinity;
      for (const b of aims) near = Math.min(near, Math.abs(at.x - b.x) + Math.abs(at.y - b.y) + Math.abs(at.z - b.z));
      return near;
    };
    for (const [eager, budget] of SEARCHES) {
      const best = new Map(), back = new Map(), done = new Set(), heap = new Heap(), GOAL = -1;
      /** Remember a way to state s (cube · 8 + way in) costing g, from state `prev`, if it is the cheapest so far. */
      const reach = (s, g, prev, at) => {
        if (g >= (best.get(s) ?? Infinity)) return;
        best.set(s, g);
        back.set(s, prev);
        heap.push(g + eager * toGo(at), s);
      };
      starts.forEach(({ n, cost }, k) => reach(n * 8 + START, cost, -2 - k, cube(n).at));   // a first cube remembers its start as −2 − its number
      for (let looked = 0; heap.size && looked < budget;) {
        const s = heap.pop();
        if (done.has(s)) continue;
        done.add(s);
        looked++;
        if (s === GOAL) {
          const way = [];
          let t = back.get(GOAL);
          const goal = goals.get(Math.floor(t / 8));
          for (; t >= 0; t = back.get(t)) way.push(Math.floor(t / 8));
          const start = starts[-2 - t];
          return { way: way.reverse(), from: start.from, to: goal.to, vias: [start.via, goal.via] };
        }
        const n = Math.floor(s / 8), came = s % 8, g = best.get(s);
        if (goals.has(n)) reach(GOAL, g + goals.get(n).cost, s, aims[0]);
        for (let w = 0; w < 6; w++) {
          const m = n + STEPS[w], next = cube(m);
          if (!next || (lane && !lane.inside(m)) || !link(n, w)) continue;
          const crowd = ((taken.size && crowded(m)) || lane?.on(m)) && ports.every(e => e.distanceTo(next.at) > 0.8) ? CROWD : 1;
          const price = next.off && ends.some(e => e.distanceTo(next.at) < LEAVE) ? (next.cost * NEAR_OFF) / KEEP_OFF : next.cost;   // getting out of a no-go place its end lies in
          reach(m * 8 + w, g + (CELL * price + AIR * hangs(n, w)) * crowd + (came !== START && came !== w ? TURN : 0), s, next.at);
        }
      }
      if (!heap.size) return null;                   // looked everywhere: there is no way
    }
    return null;
  }

  /**
   * The routes of a loom: the segments of several cables in this body that start at the same end (`root`: the
   * battery's port, or a joint's seam), to their own far ends (`finishes`, one per cable; cables going into the same
   * joint have the same one). Each end is { pos, ways, length, port, seam, took } (see leads; took(way) is told which
   * way the cable leaves it by). First the loom's way is found, growing like a tree: from the root, the far end
   * cheapest to reach is reached next – from the root or from anywhere on the loom so far (riding along it costs only
   * RIDE as much as its own length), so cables go together and each leaves the bundle where its own end is nearest.
   * Then the cables are laid along it one by one, each over the grid near its way through the loom (LANE), where lying
   * on one laid before costs more: they lie side by side (or one on another where there is no room beside). Returns
   * { points, clips } for each cable (see wireRoutes); a cable with no way over the grid gets an arch round the parts
   * (span), without clips.
   */
  function loom(root, finishes) {
    const far = [...new Set(finishes)], tips = [root, ...far].map(e => e.pos), ports = [root, ...far].filter(e => e.port).map(e => e.pos);
    const rootLeads = leads(root), farLeads = new Map(far.map(e => [e, leads(e)]));
    // the loom's way: points, each knowing the one before it (towards the root), how far along the loom it lies and the
    // lead out of the root its way starts with
    const ways = new Map();                           // far end → { at (the last point of its way), to (its lead) }
    const onLoom = [];                                // the cubes the loom lies over so far: { n, at (its point) }
    for (const left = far.slice(); left.length;) {
      const tos = left.flatMap((end, k) => farLeads.get(end).map(l => ({ p: l.p, cost: 0, way: l.way, k })));
      const froms = [...rootLeads.map(l => ({ p: l.p, cost: 0, lead: l })), ...onLoom.map(({ n, at }) => ({ n, cost: RIDE * at.along, at }))];
      const found = findWay(froms, tos, ports, tips, left.map(e => farLeads.get(e)[0].p));
      if (!found) break;                              // no way to any of them: arches (below)
      const from = froms[found.from], to = tos[found.to], end = left[to.k];
      let at = from.at ?? { p: from.lead.p, prev: null, along: 0, lead: from.lead };
      /** The loom's way goes on to point p (n: the grid's cube it lies on, if it does). */
      const step = (p, n) => { at = { p, n, prev: at, along: at.along + at.p.distanceTo(p), lead: at.lead }; };
      if (!from.at) {
        root.took(from.lead.way);
        if (found.vias[0]) step(found.vias[0]);
      }
      for (const n of found.way.slice(from.at ? 1 : 0)) {
        step(cube(n).at, n);
        onLoom.push({ n, at });
      }
      if (found.vias[1]) step(found.vias[1]);
      step(to.p);
      end.took(to.way);
      ways.set(end, { at, to });
      left.splice(to.k, 1);
    }
    const paths = finishes.map(end => {               // each cable's way through the loom, from the root's lead to its own
      const path = [];
      for (let at = ways.get(end)?.at; at; at = at.prev) path.unshift(at);
      return path;
    });
    const cables = new Map();                         // a point of the loom's way → how many cables go through it
    for (const path of paths) for (const at of path) cables.set(at, (cables.get(at) ?? 0) + 1);
    const laid = points();                            // where the loom's cables lie so far
    const lines = paths.map((path, c) => {
      const end = finishes[c], to = ways.get(end)?.to;
      if (!to) return { points: samples.slice(0, curvePoints(span(root.pos, root.ways[0], end.pos, end.ways[0], list), samples)).map(p => p.clone()), clips: [] };
      // the first cable lies along the loom's way. Each other one is laid near it, beside the cables laid before it, up
      // to where it gets onto its own way (its part of the loom no other cable takes, off the cables laid before it:
      // from there it lies along it)
      const nodes = [{ p: root.pos.clone(), up: null }, { p: path[0].p, up: null }];
      let rest = 1;                                   // the rest of its way through the loom (from this point on)
      if (c) {
        const near = points(), inside = new Map(), on = new Map();
        for (const p of densify(path.map(at => at.p), 0.1)) near.add(p);
        const own = path.slice(1, -1).filter(at => at.n !== undefined && cables.get(at) === 1 && !laid.near(at.p, 0.2));
        const tos = [...own.map(at => ({ n: at.n, cost: path.at(-1).along - at.along })), { p: to.p, cost: 0 }];
        const found = findWay([{ p: path[0].p, cost: 0 }], tos, ports, tips, [to.p], {
          inside: n => inside.get(n) ?? inside.set(n, Boolean(near.near(cube(n).at, LANE))).get(n),
          on: n => on.get(n) ?? on.set(n, Boolean(laid.near(cube(n).at, 0.2))).get(n),
        });
        if (found) {
          if (found.vias[0]) nodes.push({ p: found.vias[0], up: null });
          for (const n of found.way) if (cube(n).at.distanceTo(nodes.at(-1).p) > 0.03) nodes.push({ p: cube(n).at, up: cube(n).up });
          if (found.vias[1]) nodes.push({ p: found.vias[1], up: null });
          rest = found.to < own.length ? path.indexOf(own[found.to]) + 1 : path.length - 1;
        }
      }
      for (const { p, n } of path.slice(rest)) if (p.distanceTo(nodes.at(-1).p) > 0.03 || n === undefined) nodes.push({ p, up: n === undefined ? null : cube(n).up });
      nodes.push({ p: end.pos.clone(), up: null });
      for (const node of nodes.slice(2, -2)) onTop(node, laid, ports);   // where there is no room beside the others
      /** True when the straight cable from a to b keeps off the cables of the loom laid before it (but by the ports). */
      const apart = (a, b) => densify([a, b], 0.1).every(p => !laid.near(p, 0.2) || ports.some(e => p.distanceTo(e) < 0.8));
      const { points: line, runs } = rounded(straighten(nodes, apart), p => room(p) > -0.03);
      for (const p of densify(line, 0.1)) laid.add(p);
      return { points: line, clips: clipsOn(line, runs, root.pos, end.pos, skin) };
    });
    for (const { points: line } of lines) for (const p of densify(line, 0.1)) if (ports.every(e => p.distanceTo(e) >= 0.8)) taken.add(p);   // other looms keep off these cables
    crowds.clear();
    return lines;
  }

  /**
   * A corner of a cable (node: { p, up }) that lies in one of the loom's cables laid before it (`laid`; away from the
   * ports, where they all lie together) moves out to lie on top of it, out of the skin (or straight away from it in
   * the air) – if there is room for it there. Changes the node.
   */
  function onTop(node, laid, ports) {
    if (ports.some(e => node.p.distanceTo(e) < 0.8)) return;
    const under = laid.near(node.p, 2 * RADIUS);
    if (!under) return;
    const out = node.up ?? (node.p.distanceTo(under) > 0.01 ? node.p.clone().sub(under).normalize() : UP), p = node.p.clone();
    for (let i = 0; i < 20 && p.distanceTo(under) < 2 * RADIUS + 0.01; i++) p.addScaledVector(out, 0.02);
    if (room(p) > -0.01) node.p = p;
  }

  /**
   * The points where the cable may start to bend at an end (see loom), one for each of its ways (directions): [{ p,
   * way, out }]. `length` straight out – or a little further, past a part just in front of it; where a part right in front
   * of a port is deeper, the cable bends away before it, as soon as it is out of the plug; where the port itself is
   * covered, it runs straight on through the part (up to 1.5 further). Out of a joint's seam: until the cable's sides
   * along the axis are both out of the parts (out: it has come out of the seam). A way that doesn't come out of the
   * parts so (out of a seam), or whose straight run would pass through a part (at a port), is left out, unless every
   * way is.
   */
  function leads(end) {
    const { seam } = end;
    /** True when the cable at point p is still in the parts there. */
    const inside = p => (seam ? room(probe.copy(p).addScaledVector(seam, RADIUS)) < -GAP || room(probe.copy(p).addScaledVector(seam, -RADIUS)) < -GAP : room(p) < -GAP);
    const all = end.ways.map(way => {
      /** The point d straight out of the end along this way. */
      const at = d => end.pos.clone().addScaledVector(way, d);
      let d = end.length;
      while (d < end.length + 0.5 && inside(at(d))) d += 0.1;                          // just past what lies in front of it
      if (!seam && inside(at(d))) for (d = end.length; d > 0.1 && inside(at(d)); d -= 0.05);   // a part right in front of a port: bend away before it
      while (d < end.length + 1.5 && inside(at(d))) d += 0.1;                          // or, covered, straight on through it
      return inside(at(d)) ? { p: at(end.length), way, out: false } : { p: at(d), way, out: true };
    });
    const clear = all.filter(l => (seam ? l.out : clearLine(end.pos, l.p, GAP)));
    return clear.length ? clear : all;
  }

  /**
   * Make a way over the grid tidy: drop corners that only step along a curved surface (a small turn, and the line
   * past it still hugs the skin), that double back on the skin (sharper than 120°: two cubes side by side pulled onto
   * different shapes – a kink the grid's right-angled way never has; B-052) or that stair-step through the air, then
   * corners that lie on a straight line; and detours: a few corners round where a straight run on the skin does.
   * `apart` (a, b): whether the straight cable from a to b keeps off the other cables of its loom. The first two and
   * last two nodes (the ports and the points straight out of them) stay.
   */
  function straighten(nodes, apart) {
    /** How straight the cable goes on at node i: 1 straight on, 0 a right angle, −1 straight back. */
    const turn = i => nodes[i].p.clone().sub(nodes[i - 1].p).normalize().dot(nodes[i + 1].p.clone().sub(nodes[i].p).normalize());
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 2; i < nodes.length - 2;) {
        const a = nodes[i - 1], b = nodes[i + 1];
        const shorter = (a.up && b.up ? (turn(i) > 0.64 || turn(i) < -0.5) && hugs(a.p, b.p) : !nodes[i].up && clearLine(a.p, b.p) && calm(a.p, b.p)) && apart(a.p, b.p);
        if (shorter) nodes.splice(i, 1); else i++;
      }
    }
    for (let i = 1; i < nodes.length - 3; i++) {     // detours: up to four corners round where a straight run on the skin does
      for (let j = Math.min(i + 5, nodes.length - 2); j > i + 1; j--) {
        if (!nodes[i].up || !nodes[j].up) continue;
        let along = 0;
        for (let k = i; k < j; k++) along += nodes[k].p.distanceTo(nodes[k + 1].p);
        if (along > DETOUR * nodes[i].p.distanceTo(nodes[j].p) && hugs(nodes[i].p, nodes[j].p) && apart(nodes[i].p, nodes[j].p)) {
          nodes.splice(i + 1, j - i - 1);
          break;
        }
      }
    }
    for (let i = 2; i < nodes.length - 2;) {
      if (turn(i) > 0.9995) nodes.splice(i, 1); else i++;
    }
    return nodes;
  }

  return { loom };
}

/**
 * Where the moving pieces under joint body `link` (and everything hanging from it) swing: a test (point → true when
 * the point is somewhere one of their shapes passes as the joint turns). Each shape sweeps a slice of a ring round the
 * joint's axis: from as near the axis to as far out as it reaches, as wide along the axis as it is, and round the axis
 * as far as the joint can turn it (its limits; wheels and spinners go all the way round, and so does a shape that lies
 * round the axis).
 */
function swept(built, list, link) {
  const keys = new Set([link.key]);
  for (let more = true; more;) {                     // everything hanging from it, however deep
    more = false;
    for (const b of built.bodies) if (!keys.has(b.key) && keys.has(b.parent)) { keys.add(b.key); more = true; }
  }
  const pivot = new Vector3().setFromMatrixPosition(link.frame), axis = link.joint.axis, d = new Vector3();
  const zero = new Vector3().crossVectors(axis, Math.abs(axis.y) < 0.9 ? UP : ACROSS).normalize(), quarter = new Vector3().crossVectors(axis, zero);
  const [least, most] = link.joint.link.limits ?? [-Math.PI, Math.PI];   // how far it turns each way (angles grow turning about the axis by the right hand)
  /** Where point p lies round the axis: { t (along it), r (out from it), a (the angle round it) }. */
  const place = p => {
    d.subVectors(p, pivot);
    const t = d.dot(axis);
    d.addScaledVector(axis, -t);
    return { t, r: d.length(), a: Math.atan2(d.dot(quarter), d.dot(zero)) };
  };
  const slices = list.filter(s => keys.has(s.key)).map(s => {
    const at = corners(s).map(place), angles = at.map(c => c.a).sort((x, y) => x - y);
    // the smallest arc round the axis holding every corner: all the circle but its widest gap between corners
    let gap = angles[0] + 2 * Math.PI - angles.at(-1), from = angles[0];
    for (let i = 1; i < angles.length; i++) if (angles[i] - angles[i - 1] > gap) { gap = angles[i] - angles[i - 1]; from = angles[i]; }
    const wide = 2 * Math.PI - gap + most - least + 2 * MARGIN;
    const middle = place(s.centre), across = d.clone(), out = d.clone().normalize();
    // how far out from the axis it reaches: its middle, and its reach, looked at all round the axis
    const far = Math.max(...Array.from({ length: 16 }, (_, k) => {
      const u = zero.clone().multiplyScalar(Math.cos(k * Math.PI / 8)).addScaledVector(quarter, Math.sin(k * Math.PI / 8));
      return across.dot(u) + reachAlong(s, u);
    }));
    return {
      low: Math.min(...at.map(c => c.t)) - RADIUS, high: Math.max(...at.map(c => c.t)) + RADIUS,
      near: middle.r - reachAlong(s, out) - RADIUS, far: far + RADIUS,                 // near: its middle, less its reach towards the axis
      from: from + least - MARGIN, wide: wide >= 2 * Math.PI ? Infinity : wide,
    };
  });
  return p => {
    const { t, r, a } = place(p);
    return slices.some(s => t > s.low && t < s.high && r > s.near && r < s.far && ((a - s.from) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) < s.wide);
  };
}

/** How far shape s (see solid) reaches from its middle along the unit direction v. */
function reachAlong(s, v) {
  const { c } = s, e = s.at.elements, axes = [0, 4, 8].map(i => Math.abs(e[i] * v.x + e[i + 1] * v.y + e[i + 2] * v.z));
  if (c.type === 'box') return axes.reduce((sum, a, i) => sum + a * c.size[i] / 2, 0);
  if (c.type === 'ball') return c.r;
  return axes[1] * (c.h / 2 + (c.type === 'capsule' ? c.r : 0)) + c.r * Math.sqrt(Math.max(0, 1 - axes[1] ** 2));   // along its length, and across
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
