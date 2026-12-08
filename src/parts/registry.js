// @ts-check
/* ---------------------------------------------------------------
   The part catalogue. Every part file calls PARTS.add({...}) once per
   part (the standard is in PARTS.md in the notes). A part says:
     id, family          saved in robots: NEVER rename or reuse an id
     tab                 the build tray's tab it is shown in (one of TABS), when that isn't
                         the tab named like its family (a servo is a mover, shown with the arms)
     mass, power, level, draw, paint, stripeZones   (see PARTS.md)
     ports               a brain's: how many parts it can give orders to (src/parts/drive.js portsOf)
     size [w, h, d]      the box the whole part fits in (checked by the validator)
     sockets             places other parts snap on: { id, pos, normal, size, link? }
                         `link` = the moving piece the socket sits on (e.g. a servo's disk)
     collider            simple physics shapes of the part's fixed piece (see SHAPES)
     links               moving pieces with their own physics body and a joint, by name:
                         { pos, axis, joint, mass, collider, limits?, speed?, strength?, on? }
                         joint 'motor' spins freely when driven (wheels), 'free' turns
                         freely on its axle with no motor (a cart's wheel), 'servo' turns to
                         an angle, 'finger' opens and closes (claws), 'spin' spins by
                         itself while its part has power (a spinner), 'bend' is a springy
                         joint that nothing drives: it gives under a load and springs back
                         to how it was built (a tentacle's segments), 'hang' is a free
                         hinge nothing drives: what is on it swings down by its own
                         weight and hangs straight below the hinge (a crane's fork),
                         'fling' is a throwing arm (the Kastari: src/sim/throw.js swings
                         it; the arm buttons never move it), 'pen' is a pen arm's lift
                         (the Pennaarmur: src/sim/pen.js lowers its pen to the floor and
                         lifts it; the arm buttons never move it);
                         gearing: speed = how fast it turns and strength = how hard it
                         pushes (a bend: how stiff its spring is; a hang: how hard its
                         damper is), both times the normal one of its kind (1; see
                         src/sim/robot.js). on = the name of another of the part's
                         links that this one hangs from (listed before it: a chain of
                         segments); without it a link hangs from the part's fixed piece
     port, portDir       where the power wire plugs in, and the way the cable leaves it (a unit [x, y, z])
     twinPorts           its other cable glands, a list of { pos, dir }, each facing another way, for a part that
                         may be turned so its port faces down on a side: the cable plugs into whichever faces up the
                         most (side by side: a part's the one at the back, a battery's its port), never down into the
                         car or the floor (robot.js portAt). A gland facing one side has a twin facing the other, so
                         a part's mirror image (Spegla) has the mirror gland too (the validator checks it)
     sparkPoint, smokePoint   positions for the effects
     hitZone             fight tools: where they hit, a ball { pos, r } in part units
                         (on a moving piece when it names its `link`), for the arena later
     mows                a mower's blade: { link, r } – the moving piece that spins it (a 'spin' link) and the radius
                         of the circle it cuts, round that link's pivot, across its axis (src/sim/garden.js)
     throws              a throwing arm (the Kastari): { link: its 'fling' link, seat: where a ball's middle sits in its
                         cup with the arm at rest } – its arm turns about its X axis, swinging from back over the top to the front (src/sim/throw.js)
     fork                a fork: { link, seat: [x, y, z], ahead: [x, y, z] } – the moving piece its tines are on, where a
                         crate's middle sits on them and the way they point (a unit), in part units at rest; a crate
                         at its lowered tips is scooped onto them when the arm lifts (src/sim/grab.js)
     pen                 a pen arm (the Pennaarmur): { link: its 'pen' link, tip: the tip of its nib, in part units
                         at rest } – where it draws on the floor (src/sim/pen.js)
     keepClear           where cables never run (shapes like collider): its face, a tool's working end
     jet                 an air-jet booster's nozzle: { pos, dir (a unit [x, y, z]) } – the air leaves pos along dir
                         and pushes the robot the other way (src/sim/boost.js)
     blower              a bubble blower's mouth: { pos, dir } – bubbles leave pos along dir (src/gfx/puffs.js)
     sways               true for a springy part (an antenna): in the test hall it wobbles as the robot moves – only the
                         picture (src/gfx/gadgets.js)
     honks               true for a horn: the test hall's horn button honks it (src/gfx/gadgets.js)
     face                true for a part made for a front socket (a mask): its face looks along +Y with its top
                         towards −Z – the tray's picture stands it up, its face to us (src/workshop/pictures.js)
     build(look)         makes the three.js meshes. A child named like a link holds that
                         link's meshes, placed at the link's pos (the game moves it with physics).
   Positions are in the part's own units: origin = where it attaches, +Y = away from its parent.
   --------------------------------------------------------------- */

import { Group } from 'three/webgpu';

export const FAMILIES = ['brain', 'power', 'chassis', 'mover', 'tool', 'sensor', 'look'];
// the build tray's tabs, by job, in order: wheels (the mover tab), arms (what lifts and turns), tools (an arm's end) …
// Only the tray uses them; a part's family stays what it is (saved robots never see a tab).
export const TABS = ['brain', 'power', 'chassis', 'mover', 'arm', 'tool', 'sensor', 'look'];
export const POWER = ['none', 'motor', 'servo', 'claw', 'tool', 'light', 'sensor', 'source'];
export const JOINTS = ['motor', 'free', 'servo', 'finger', 'spin', 'bend', 'hang', 'fling', 'pen'];

/** True for a wheel's moving piece: a round tyre on an axle, driven by a motor or turning freely. @param {Link} link */
export const isWheel = link => link.joint === 'motor' || link.joint === 'free';
/** True for a springy joint nothing drives (a tentacle's segment): it only gives under a load. @param {Link} link */
export const isBend = link => link.joint === 'bend';
/**
 * True for a joint nothing drives: a springy bend, or a free hang (a crane fork's hinge) – it only gives under a load or
 * its own weight, so no button, program or motion arrow moves it. @param {Link} link
 */
export const undriven = link => link.joint === 'bend' || link.joint === 'hang';
// collider shapes: box { size: [w, h, d] }, ball { r }, cylinder { r, h } and capsule { r, h } stand on +Y;
// every shape can have pos [x, y, z] and rot [x, y, z] (radians), and friction (default 0.8); pad: true makes it a
// rubber grip pad (its own friction counts whatever it touches; otherwise the slipperier surface wins)
export const SHAPES = ['box', 'ball', 'cylinder', 'capsule'];

/** Every part of the catalogue, by id. @type {Map<string, PartDef>} */
const byId = new Map();

/**
 * The group a part's build() puts one moving piece's meshes in: named like the link, placed at the link's pivot.
 * @param {string} name
 * @param {Link} link
 */
export function linkGroup(name, link) {
  const g = new Group();
  g.name = name;
  g.position.set(...link.pos);
  return g;
}

/** True for an [x, y, z] list of numbers. */
const isVec = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
/** True for a way: an [x, y, z] list of length 1. */
const isWay = v => isVec(v) && Math.abs(Math.hypot(...v) - 1) < 1e-6;
/** True when no two of these ways point (nearly) the same way. @param {number[][]} ways */
const apart = ways => ways.every((a, i) => ways.slice(i + 1).every(b => Math.hypot(...a.map((v, k) => v - b[k])) > 0.5));

/**
 * Problems with a list of collider shapes (empty list = fine).
 * @param {string} where
 * @param {Collider[]} shapes
 * @returns {string[]}
 */
function shapeProblems(where, shapes) {
  if (!Array.isArray(shapes) || !shapes.length) return [`${where}: needs at least one collider shape`];
  return shapes.flatMap((s, i) => [
    !SHAPES.includes(s.type) && `${where} collider ${i}: unknown type ${s.type}`,
    s.type === 'box' && !isVec(s.size) && `${where} collider ${i}: box needs size [w, h, d]`,
    s.type !== 'box' && !(s.r > 0) && `${where} collider ${i}: needs r`,
    (s.type === 'cylinder' || s.type === 'capsule') && !(s.h > 0) && `${where} collider ${i}: needs h`,
    s.pos && !isVec(s.pos) && `${where} collider ${i}: pos must be [x, y, z]`,
    s.rot && !isVec(s.rot) && `${where} collider ${i}: rot must be [x, y, z]`,
  ]).filter(Boolean);
}

/**
 * Every problem with a part definition, as a list of plain sentences (empty list = the part is fine).
 * @param {PartSpec} def
 * @returns {string[]}
 */
export function partProblems(def) {
  const links = def.links || {};
  const problems = [
    !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(def.id || '') && `id "${def.id}" must be lowercase words joined by -`,
    !FAMILIES.includes(def.family) && `family "${def.family}" is not one of ${FAMILIES.join(', ')}`,
    def.tab !== undefined && !TABS.includes(def.tab) && `tab "${def.tab}" is not one of ${TABS.join(', ')}`,
    !POWER.includes(def.power) && `power "${def.power}" is not one of ${POWER.join(', ')}`,
    def.level !== undefined && ![1, 2, 3].includes(def.level) && 'level (Styrkur) must be 1, 2 or 3',
    // the power model works with these: a source without them gives nothing sensible, a user without draw runs for free
    def.power === 'source' && !(def.capacity > 0 && def.energy > 0) && 'a power source needs its capacity (Afl) and energy (Orka), both above 0',
    !['none', 'source'].includes(def.power) && !(def.draw > 0) && 'a part that uses power needs its draw (Afl, above 0)',
    def.family === 'brain' && !(Number.isInteger(def.ports) && def.ports > 0) && 'a brain needs its ports (a whole number above 0)',
    !(def.mass > 0) && 'mass must be above 0',
    !isVec(def.size) && 'size must be [w, h, d]',
    typeof def.build !== 'function' && 'build(look) is missing',
    !(typeof def.paint?.main === 'string' && typeof def.paint?.metal === 'string') && 'paint needs { main, metal } colour keys',
    !Array.isArray(def.sockets) && 'sockets must be a list',
    ...shapeProblems('part', def.collider),
    def.hitZone && !(isVec(def.hitZone.pos) && def.hitZone.r > 0 && (!def.hitZone.link || links[def.hitZone.link])) && 'hitZone needs { pos: [x, y, z], r } and, if it names one, a link that exists',
    def.mows && !(def.mows.r > 0 && links[def.mows.link]?.joint === 'spin') && 'mows needs { link: a spin link of this part, r }',
    def.throws && !(links[def.throws.link]?.joint === 'fling' && isVec(def.throws.seat)) && 'throws needs { link: a fling link of this part, seat: [x, y, z] }',
    def.fork && !(links[def.fork.link] && isVec(def.fork.seat) && isWay(def.fork.ahead)) && 'fork needs { link: a link of this part, seat: [x, y, z], ahead: a unit [x, y, z] }',
    def.pen && !(links[def.pen.link]?.joint === 'pen' && isVec(def.pen.tip)) && 'pen needs { link: a pen link of this part, tip: [x, y, z] }',
    ...(def.keepClear ? shapeProblems('keepClear', def.keepClear) : []),
    ...['jet', 'blower'].map(k => def[k] && !(isVec(def[k].pos) && isWay(def[k].dir)) && `${k} needs { pos: [x, y, z], dir: a unit [x, y, z] }`),
    def.port && !(isVec(def.port) && isWay(def.portDir)) && 'port needs [x, y, z] and a unit portDir (the way the cable leaves)',
    def.twinPorts !== undefined && !(isWay(def.portDir) && Array.isArray(def.twinPorts) && def.twinPorts.length > 0
      && def.twinPorts.every(g => isVec(g?.pos) && isWay(g?.dir)) && apart(glandsOf(def).map(g => g.dir)))
      && 'twinPorts needs a port of its own and a list of { pos: [x, y, z], dir: a unit [x, y, z] }, each facing another way than the others',
  ];
  const ids = new Set();
  for (const s of def.sockets || []) {
    problems.push(
      ids.has(s.id) && `socket "${s.id}" appears twice`,
      !isVec(s.pos) && `socket "${s.id}": pos must be [x, y, z]`,
      !(isVec(s.normal) && Math.abs(Math.hypot(...s.normal) - 1) < 1e-6) && `socket "${s.id}": normal must be a unit [x, y, z]`,
      s.link && !links[s.link] && `socket "${s.id}": link "${s.link}" does not exist`,
      links[s.link]?.joint === 'hang' && `socket "${s.id}": nothing sits on a free hinge's piece – it hangs plumb by itself`,
    );
    ids.add(s.id);
  }
  const before = new Set();
  for (const [name, l] of Object.entries(links)) {
    problems.push(
      l.on !== undefined && !before.has(l.on) && `link "${name}": on "${l.on}" must be another link listed before it`,
      !JOINTS.includes(l.joint) && `link "${name}": joint must be one of ${JOINTS.join(', ')}`,
      !isVec(l.pos) && `link "${name}": pos must be [x, y, z]`,
      !(isVec(l.axis) && Math.abs(Math.hypot(...l.axis) - 1) < 1e-6) && `link "${name}": axis must be a unit [x, y, z]`,
      !(l.mass > 0) && `link "${name}": mass must be above 0`,
      ...shapeProblems(`link "${name}"`, l.collider),
      // a wheel's first shape is its tyre: the drive speed is worked out from its radius
      isWheel(l) && !['cylinder', 'ball'].includes(l.collider?.[0]?.type) && `link "${name}": a wheel's first collider must be its round tyre (cylinder or ball)`,
      ...['speed', 'strength'].map(k => l[k] !== undefined && !(l[k] > 0) && `link "${name}": ${k} is its gearing, a number above 0`),
    );
    before.add(name);
  }
  return problems.filter(Boolean);
}

export const PARTS = /** @satisfies {Sealed} */ ({
  /**
   * Add a part to the catalogue. A broken definition is a programming mistake, so it stops with a clear message.
   * @param {PartSpec} def
   */
  add(def) {
    const problems = partProblems(def);
    if (byId.has(def.id)) problems.push(`id "${def.id}" is already used`);
    if (problems.length) throw new Error(`Part ${def.id}: ${problems.join('; ')}`);
    byId.set(def.id, Object.freeze({ links: {}, stripeZones: [], level: 1, draw: 0, ...def }));
  },
  /** The part with this id, or undefined. */
  get: id => byId.get(id),
  /** Every part, in the order they were added. */
  all: () => [...byId.values()],
});

/**
 * True for a loose wheel: its wheel spins about the part's own +Y, so lying on its socket it looks like a puck – a
 * picture of it stands it up, as it sits on a robot's side.
 * @param {PartDef} def
 */
export const isLooseWheel = def => Object.values(def.links).some(l => isWheel(l) && l.axis[1] === 1);

/** The build tray's tab a part is shown in: its own `tab`, else the one named like its family. @param {PartDef} def */
export const tabOf = def => def.tab ?? def.family;

/**
 * A part's cable glands, its own port first and then its twins: [{ pos, dir }] in the part's units (none for a part
 * without a port). Where the cable really plugs in is chosen from these (robot.js portAt).
 * @param {PartSpec} def
 * @returns {{ pos: Vec3, dir: Vec3 }[]}
 */
export const glandsOf = def => (def.port ? [{ pos: def.port, dir: def.portDir }, ...(def.twinPorts ?? [])] : []);
