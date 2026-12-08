/* ---------------------------------------------------------------
   Tool family (Armar og verkfæri): arms and the things on their ends,
   and what a robot carries to stand firm and take a push: the Lóð
   (a heavy weight) and the armour wedge (both in the Botnar tab).
   --------------------------------------------------------------- */
import { Group } from 'three/webgpu';
import { at, box, roundBox, cylinder, roundCylinder, piston, bolts, rod, tyre, lathe, ball, ring } from '../gfx/shapes.js';
import { bakePiece } from '../gfx/merge.js';
import { stripes } from '../gfx/stripes.js';
import { glow, metal, rubber, gem, inkOf } from '../gfx/paint.js';
import { PARTS, linkGroup } from './registry.js';

const QUARTER = Math.PI / 2;
const CYAN = 0x3fd8ff;                     // power glows cyan (the HUD's cyan)

/**
 * A group that turns an upright drawing of a part for a robot's front (y up, z forward, the socket at the origin) into
 * the part's own space (y = out of its socket): a quarter turn about x. On a front socket (turn 0) it stands as drawn.
 */
const frontUp = g => at(new Group().add(g), 0, 0, 0, -QUARTER, 0, 0);

/*
 * Stuttur armur (short arm), a hydraulic limb: a candy armour sleeve round a metal core, between two round metal
 * collars with glowing cyan rings; a piston on each side pushes from collar to collar. The socket is on the far
 * collar. Paint: main = the sleeve; metal = core, collars, pistons and bolts; stripe = along the sleeve, front and
 * back (bands go round it).
 */
const ARM = { size: [0.62, 1.0, 0.62], bevel: 0.2, run: 'y', face: 'z', loop: true };

/** The arm's shapes. */
function armShapes(paint) {
  const g = new Group(), ring = glow(CYAN, 2);
  g.add(at(roundBox(0.4, 1.3, 0.4, paint.metal, 0.08, 1), 0, 0.8, 0));                  // core
  for (const [y, light] of [[0.1, 0.23], [1.5, 1.37]]) {
    g.add(at(roundCylinder(0.45, 0.2, paint.metal, 0.07, 16), 0, y, 0));                // collar
    g.add(at(cylinder(0.39, 0.03, ring, 16), 0, light, 0));                               // its light ring
  }
  g.add(at(roundBox(...ARM.size, paint.main, ARM.bevel, 2), 0, 0.8, 0));                // sleeve
  for (const s of [1, -1]) g.add(piston([s * 0.42, 0.2, 0], [s * 0.42, 1.4, 0], 0.075, paint.metal, metal('chrome')));
  g.add(bolts([[0.18, 0.44, 0.31, 'z'], [-0.18, 0.44, 0.31, 'z'], [0.18, 1.16, 0.31, 'z'], [-0.18, 1.16, 0.31, 'z']], paint.metal, 0.08));
  return g;
}

PARTS.add({
  id: 'arm-short', family: 'tool', tab: 'arm', mass: 0.25, power: 'none',
  paint: { main: 'emerald', metal: 'steel', stripe: null },
  stripeZones: ['band'],
  size: [0.95, 1.6, 0.95],
  sockets: [{ id: 'end', pos: [0, 1.6, 0], normal: [0, 1, 0], size: 's' }],
  collider: [{ type: 'box', size: [0.72, 1.6, 0.72], pos: [0, 0.8, 0] }],
  /** The arm's meshes (no moving pieces). */
  build(look) {
    const g = bakePiece('arm-short', armShapes, look);
    if (look.stripe) g.add(at(stripes(look.pattern, look.stripe, ARM), 0, 0.8, 0));
    return g;
  },
});

const PAD = 1.6;                           // how well a rubber grip pad grips (B-041; candy and metal grip 0.8)

/**
 * A claw finger link on the knuckle at x (side 1 = left, +X). Positive angles open it (it swings outward). Its
 * physics shapes follow its look: a straight lower segment and the upper segment bent inward, whose inside is the
 * rubber pad. A straight finger squeezed a round thing out towards its tips and shook it (B-041); the bent tips
 * cradle it and the rubber holds it.
 */
const finger = side => ({
  pos: [side * 0.42, 0.72, 0], axis: [0, 0, -side], joint: 'finger', mass: 0.06, limits: [-0.12, 0.7],
  collider: [
    { type: 'box', size: [0.34, 0.68, 0.5], pos: [0, 0.36, 0] },
    { type: 'box', size: [0.3, 0.62, 0.44], pos: [-side * 0.14, 1.0, 0], rot: [0, 0, side * 0.38], friction: PAD, pad: true },
  ],
});

/**
 * One finger's shapes round its knuckle: a metal knuckle, a candy lower segment with a piston on its front, a
 * metal middle joint, a candy upper segment bent inward with a rubber grip pad inside and a metal tip.
 */
function fingerShapes(paint, side) {
  const g = new Group(), bend = side * 0.38;
  g.add(at(cylinder(0.24, 0.52, paint.metal, 16), 0, 0, 0, QUARTER, 0, 0));             // knuckle
  g.add(at(roundBox(0.34, 0.62, 0.5, paint.main, 0.1, 1), 0, 0.38, 0));                 // lower segment
  g.add(piston([0, 0.1, 0.29], [-side * 0.04, 0.64, 0.29], 0.055, paint.metal, metal('chrome')));
  g.add(at(cylinder(0.15, 0.54, paint.metal, 12), -side * 0.02, 0.72, 0, QUARTER, 0, 0));  // middle joint
  g.add(at(roundBox(0.3, 0.5, 0.44, paint.main, 0.1, 1), -side * 0.11, 0.96, 0, 0, 0, bend));   // upper segment
  g.add(at(box(0.06, 0.36, 0.34, rubber()), -side * 0.24, 0.92, 0, 0, 0, bend));         // grip pad
  g.add(at(roundBox(0.26, 0.2, 0.4, paint.metal, 0.08, 1), -side * 0.21, 1.21, 0, 0, 0, bend));  // tip
  return g;
}

/*
 * Kló (claw), a gripper: an armoured palm on a metal wrist with a glowing ring, a gold hexagon with a glowing core
 * on its face, and two jointed fingers on metal knuckle axles. The fingers open and close (each is its own moving
 * piece). The cable plugs into the palm's back or, when that faces the floor or a neighbour, the side facing up,
 * under an axle (twinPorts). Paint: main = palm and finger segments; metal = wrist, axles, joints, pistons, tips and bolts.
 */
const CLAW = { fingerL: finger(1), fingerR: finger(-1) };

/** The palm's fixed shapes: wrist and its light ring, palm, gold hexagon with its glowing core, axles, bolts. */
function palmShapes(paint) {
  const g = new Group();
  g.add(at(roundCylinder(0.42, 0.22, paint.metal, 0.07, 12), 0, 0.11, 0));              // wrist
  g.add(at(cylinder(0.38, 0.04, glow(CYAN, 2), 16), 0, 0.24, 0));                       // its light ring
  g.add(at(roundBox(1.25, 0.5, 0.75, paint.main, 0.16, 2), 0, 0.45, 0));                // palm
  g.add(at(cylinder(0.21, 0.05, metal('gold'), 6), 0, 0.45, 0.39, QUARTER, 0, 0));       // gold hexagon
  g.add(at(cylinder(0.13, 0.05, glow(CYAN, 3), 6), 0, 0.45, 0.41, QUARTER, 0, 0));      // its glowing core
  for (const s of [1, -1]) g.add(at(cylinder(0.17, 0.82, paint.metal, 12), s * 0.42, 0.72, 0, QUARTER, 0, 0));   // axles
  g.add(bolts([[0.42, 0.72, 0.41, 'z'], [-0.42, 0.72, 0.41, 'z'], [0.42, 0.72, -0.41, 'z'], [-0.42, 0.72, -0.41, 'z']], paint.metal, 0.1));
  return g;
}
PARTS.add({
  id: 'claw', family: 'tool', mass: 0.25, power: 'claw', level: 1, draw: 1,
  paint: { main: 'emerald', metal: 'steel', stripe: null },
  size: [1.35, 2.05, 0.9],
  sockets: [],
  collider: [{ type: 'box', size: [1.25, 0.7, 0.75], pos: [0, 0.35, 0] }],
  keepClear: [{ type: 'box', size: [1.5, 1.9, 1.0], pos: [0, 1.65, 0] }],   // the fingers and what they grab, a little past their tips
  links: CLAW,
  port: [0, 0.45, -0.38], portDir: [0, 0, -1], twinPorts: [{ pos: [-0.63, 0.38, 0], dir: [-1, 0, 0] }, { pos: [0.63, 0.38, 0], dir: [1, 0, 0] }],
  sparkPoint: [0, 0.8, 0.3], smokePoint: [0, 0.9, -0.3],
  /** The claw's meshes; each finger goes in a child named like its link. */
  build(look) {
    const g = bakePiece('claw', palmShapes, look);
    for (const [name, side] of [['fingerL', 1], ['fingerR', -1]]) {
      g.add(linkGroup(name, CLAW[name]).add(bakePiece(`claw:${name}`, paint => fingerShapes(paint, side), look)));
    }
    return g;
  },
});

/*
 * Langur armur (long arm): the short arm's big brother, twice as long – more reach, but a load at its end pulls
 * twice as hard on the servo that lifts it. A long candy armour sleeve on a metal core, a metal elbow band with a light
 * ring round its middle, round collars at both ends (a light ring under the far one), a long piston on each side and a
 * cable conduit clipped up its back. The socket is on the far collar. Paint: main = the sleeve; metal = core, collars,
 * elbow band, pistons, conduit and bolts; stripe = along the sleeve, over its front and down its sides.
 */
const LONG = 2.8;                                      // its length, from socket to socket
const SLEEVE = { size: [0.62, LONG - 0.56, 0.62], bevel: 0.2, run: 'y', face: 'z', loop: false };

/** The long arm's shapes. */
function longArmShapes(paint) {
  const g = new Group(), ring = glow(CYAN, 2);
  g.add(at(box(0.4, LONG - 0.3, 0.4, paint.metal), 0, LONG / 2, 0));                      // core
  for (const y of [0.1, LONG - 0.1]) g.add(at(roundCylinder(0.45, 0.2, paint.metal, 0.07, 12), 0, y, 0));   // end collars
  g.add(at(cylinder(0.39, 0.03, ring, 12), 0, LONG - 0.23, 0));                           // the far collar's light ring
  g.add(at(roundBox(...SLEEVE.size, paint.main, SLEEVE.bevel, 2), 0, LONG / 2, 0));      // sleeve
  g.add(at(roundCylinder(0.43, 0.26, paint.metal, 0.07, 12), 0, LONG / 2, 0));           // elbow band
  g.add(at(cylinder(0.45, 0.04, ring, 12), 0, LONG / 2, 0));                             // its light ring
  for (const s of [1, -1]) g.add(piston([s * 0.42, 0.2, 0], [s * 0.42, LONG - 0.2, 0], 0.075, paint.metal, metal('chrome')));
  g.add(rod([0, 0.3, -0.4], [0, LONG - 0.3, -0.4], 0.07, paint.metal, 8));                // cable conduit up the back
  for (const y of [0.55, LONG - 0.55]) g.add(at(box(0.26, 0.1, 0.12, paint.metal), 0, y, -0.36));   // its clips
  g.add(bolts([[0.18, 0.55, 0.31, 'z'], [-0.18, 0.55, 0.31, 'z'], [0.18, LONG - 0.55, 0.31, 'z'], [-0.18, LONG - 0.55, 0.31, 'z']], paint.metal, 0.08));
  return g;
}

PARTS.add({
  id: 'arm-long', family: 'tool', tab: 'arm', mass: 0.4, power: 'none',
  paint: { main: 'emerald', metal: 'steel', stripe: null },
  stripeZones: ['band'],
  size: [0.95, LONG, 0.95],
  sockets: [{ id: 'end', pos: [0, LONG, 0], normal: [0, 1, 0], size: 's' }],
  collider: [{ type: 'box', size: [0.72, LONG, 0.72], pos: [0, LONG / 2, 0] }],
  /** The long arm's meshes (no moving pieces). */
  build(look) {
    const g = bakePiece('arm-long', longArmShapes, look);
    if (look.stripe) g.add(at(stripes(look.pattern, look.stripe, SLEEVE), 0, LONG / 2, 0));
    return g;
  },
});

/*
 * Kolkrabbaarmur (tentacle arm, a gift part): a bendy arm like an octopus's – a metal collar with a glowing ring, then
 * a chain of four plump candy segments on round metal knuckles, thinner towards the tip, with a pair of suckers down
 * one side of each (pale pearl rims round dark cups). Each segment is its own moving piece on a springy joint (`bend`, src/sim/robot.js) that nothing
 * drives: it hangs from the one before it, so the arm curls down under its own weight, more with a tool on its tip,
 * and swings and wobbles when the servo it sits on turns. Only four joints (not dozens), so it costs the physics
 * little. It is built straight, so a claw on its tip points the way the arm does and grabs like one on an arm. The
 * tip has a socket for a claw or anything else. Paint: main = the segments, the collar's neck and the round tip;
 * metal = collar, knuckles, tip plate and bolts.
 */
const TENTACLE = {
  base: 0.45,                                 // the collar and its neck, under the first knuckle
  length: 0.58,                               // each segment, knuckle to knuckle
  radii: [0.44, 0.39, 0.34, 0.29, 0.23],      // the segments' thickness at each knuckle, from the collar to the tip
  stiff: [1, 0.75, 0.55, 0.35],               // each knuckle's spring (× a bend's), softer towards the tip
  limits: [-0.7, 0.7],                        // how far a knuckle bends either way (radians)
};
const TIP_PLATE = 0.1;                                       // the thickness of the plate on the tip
/** The segments, from the collar out: each one's name, knuckle height and thickness at both ends. */
const SEGMENTS = TENTACLE.stiff.map((_, i) => ({ name: `seg${i + 1}`, y: TENTACLE.base + i * TENTACLE.length, r0: TENTACLE.radii[i], r1: TENTACLE.radii[i + 1] }));
const TIP = SEGMENTS.at(-1);
const TIP_AT = TIP.y + TENTACLE.length + TIP.r1 + 0.02;      // the tip socket, on the tip plate's face

/** The tentacle's links: each segment springs on its knuckle, hanging from the segment before it. */
const TENTACLE_LINKS = Object.fromEntries(SEGMENTS.map((s, i) => [s.name, {
  pos: [0, s.y, 0], axis: [1, 0, 0], joint: 'bend', mass: 0.1, limits: TENTACLE.limits, strength: TENTACLE.stiff[i],
  ...(i ? { on: SEGMENTS[i - 1].name } : {}),
  collider: [{ type: 'capsule', r: (s.r0 + s.r1) / 2, h: TENTACLE.length, pos: [0, TENTACLE.length / 2, 0] }],
}]));

/** The collar's shapes (the fixed piece): a metal collar with its light ring, a candy neck up to the first knuckle, bolts. */
function collarShapes(paint) {
  const g = new Group(), r = TENTACLE.radii[0];
  g.add(at(roundCylinder(0.5, 0.2, paint.metal, 0.07, 16), 0, 0.1, 0));                 // collar
  g.add(at(cylinder(0.46, 0.03, glow(CYAN, 2), 16), 0, 0.21, 0));                        // its light ring
  g.add(lathe([[0.42, 0.2], [r * 1.02, 0.26], [r * 0.8, TENTACLE.base]], paint.main, 14));   // neck
  g.add(bolts([[0.33, 0.2, 0.33], [-0.33, 0.2, 0.33], [0.33, 0.2, -0.33], [-0.33, 0.2, -0.33]], paint.metal, 0.07));
  return g;
}

/**
 * Segment s's shapes round its knuckle: the metal knuckle ball, a plump candy body that overlaps the next one a little
 * (so the arm reads as one bendy limb) and thins towards it, two suckers (a pearl rim round a dark rubber cup) down its front (+Z) – and on the
 * last one a round candy tip with a metal plate on its end.
 */
function segmentShapes(paint, s) {
  const g = new Group(), L = TENTACLE.length, mid = (s.r0 + s.r1) / 2;
  g.add(ball(s.r0 * 0.9, paint.metal, 8));                                               // knuckle
  g.add(lathe([[s.r0 * 0.8, -0.04], [s.r0 * 1.02, 0.12 * L], [mid * 1.1, 0.5 * L], [s.r1 * 1.02, 0.88 * L], [s.r1 * 0.8, L + 0.02]], paint.main, 12));
  for (const k of [0.34, 0.68]) {
    const r = s.r0 + (s.r1 - s.r0) * k;                                                   // the body's thickness there
    g.add(at(cylinder(r * 0.42, 0.08, gem('pearl'), 8), 0, k * L, r * 1.04, QUARTER, 0, 0));  // sucker rim (pale, as an octopus's)
    g.add(at(cylinder(r * 0.26, 0.09, rubber(), 6), 0, k * L, r * 1.05, QUARTER, 0, 0));      // its cup
  }
  if (s === TIP) {
    g.add(at(ball(s.r1 * 1.02, paint.main, 10), 0, L, 0));                                // round tip
    g.add(at(roundCylinder(0.2, TIP_PLATE, paint.metal, 0.03, 12), 0, TIP_AT - s.y - TIP_PLATE / 2, 0));    // tip plate
  }
  return g;
}

PARTS.add({
  id: 'arm-tentacle', family: 'tool', tab: 'arm', mass: 0.1, power: 'none',
  paint: { main: 'emerald', metal: 'gunmetal', stripe: null },
  size: [1.05, TIP_AT, 1.05],
  sockets: [{ id: 'end', pos: [0, TIP_AT, 0], normal: [0, 1, 0], size: 's', link: TIP.name }],
  collider: [{ type: 'cylinder', r: 0.44, h: TENTACLE.base, pos: [0, TENTACLE.base / 2, 0] }],
  links: TENTACLE_LINKS,
  /** The tentacle's meshes: the collar, and each segment in a child named like its link. */
  build(look) {
    const g = bakePiece('arm-tentacle', collarShapes, look);
    for (const s of SEGMENTS) g.add(linkGroup(s.name, TENTACLE_LINKS[s.name]).add(bakePiece(`arm-tentacle:${s.name}`, paint => segmentShapes(paint, s), look)));
    return g;
  },
});

/*
 * Snúningsdiskur (turntable), a robot's waist: a wide, low candy drum on a bolted metal base plate with a motor pod
 * at the back (a cable gland on each of its sides and one on its back: the cable takes the one facing up or back, twinPorts)
 * whose little pinion gear drives a big geared metal disk. The disk sits on a glowing
 * bearing and turns about the part's +Y to an angle (±90°) and holds it – whatever sits on its top socket turns with
 * it. A candy top with a metal hub, a glowing core and a glowing arrow pointing to its front, so you can see which way
 * it faces. Paint: main = drum, motor pod and the disk's top; metal = base plate, pinion, disk, gear teeth, hub, gland
 * and bolts.
 */
const TABLE = { pivot: 0.42, r: 1.0, h: 0.22 };        // the disk: its pivot height, radius and thickness
const TABLE_TOP = TABLE.h + 0.05;                       // the top of the candy top and the hub, above the pivot (the top socket)
const TEETH = 24;                                       // gear teeth round the disk

/** The turntable's fixed shapes: base plate, drum, glowing bearing, motor pod with its pinion gear, gland, bolts. */
function tableBaseShapes(paint) {
  const g = new Group();
  g.add(at(roundCylinder(1.15, 0.12, paint.metal, 0.04, 16), 0, 0.06, 0));               // base plate
  g.add(at(roundCylinder(0.98, 0.26, paint.main, 0.08, 24), 0, 0.25, 0));                // drum
  g.add(at(cylinder(1.0, 0.04, glow(CYAN, 3), 24), 0, TABLE.pivot - 0.03, 0));           // glowing bearing
  g.add(at(roundBox(0.62, 0.3, 0.4, paint.main, 0.1, 1), 0, 0.27, -1.0));               // motor pod at the back
  g.add(at(cylinder(0.17, 0.2, paint.metal, 8), 0, TABLE.pivot + 0.1, -1.25));            // its pinion gear, in the disk's teeth
  for (const s of [1, -1]) g.add(at(cylinder(0.1, 0.18, paint.metal, 8), s * 0.4, 0.27, -1.0, 0, 0, QUARTER));   // cable glands (power in), on its sides
  g.add(at(cylinder(0.1, 0.18, paint.metal, 8), 0, 0.22, -1.29, QUARTER, 0, 0));          // its twin, on its back under the pinion
  g.add(bolts([0, 1, 2, 3].map(i => [Math.cos((i + 0.5) * QUARTER) * 1.06, 0.12, Math.sin((i + 0.5) * QUARTER) * 1.06]), paint.metal, 0.07));
  return g;
}

/** The turning disk's shapes round its pivot: geared disk, candy top, hub with its glowing core, glowing arrow, bolts. */
function tableDiskShapes(paint) {
  const g = new Group();
  g.add(at(roundCylinder(TABLE.r, TABLE.h, paint.metal, 0.07, 24), 0, TABLE.h / 2, 0));  // disk
  for (let i = 0; i < TEETH; i++) {                                                       // gear teeth round its rim
    const a = (i / TEETH) * Math.PI * 2;
    g.add(at(box(0.16, 0.16, 0.12, paint.metal), Math.cos(a) * (TABLE.r + 0.04), TABLE.h / 2, Math.sin(a) * (TABLE.r + 0.04), 0, -a, 0));
  }
  g.add(at(cylinder(0.86, 0.06, paint.main, 24), 0, TABLE_TOP - 0.03, 0));               // candy top
  g.add(at(cylinder(0.32, 0.06, paint.metal, 16), 0, TABLE_TOP - 0.025, 0));              // hub
  g.add(at(cylinder(0.18, 0.06, glow(CYAN, 3), 16), 0, TABLE_TOP - 0.02, 0));             // its glowing core
  g.add(at(box(0.1, 0.03, 0.42, glow(CYAN, 3)), 0, TABLE_TOP, 0.58));                     // glowing arrow to the front…
  for (const s of [1, -1]) g.add(at(box(0.08, 0.03, 0.27, glow(CYAN, 3)), s * 0.075, TABLE_TOP, 0.76, 0, -s * 0.69, 0));   // …and its head
  g.add(bolts([[0.62, TABLE_TOP, 0], [-0.62, TABLE_TOP, 0], [0, TABLE_TOP, -0.62]], paint.metal, 0.08));
  return g;
}

const TURNTABLE = {
  table: {
    pos: [0, TABLE.pivot, 0], axis: [0, 1, 0], joint: 'servo', mass: 0.2, limits: [-QUARTER, QUARTER], speed: 0.6,
    collider: [{ type: 'cylinder', r: TABLE.r + 0.1, h: TABLE_TOP, pos: [0, TABLE_TOP / 2, 0] }],
  },
};
PARTS.add({
  id: 'turntable', family: 'tool', tab: 'arm', mass: 0.4, power: 'servo', level: 1, draw: 1,
  paint: { main: 'topaz', metal: 'steel', stripe: null },
  size: [2.35, TABLE.pivot + TABLE_TOP, 2.9],
  sockets: [{ id: 'top', pos: [0, TABLE.pivot + TABLE_TOP, 0], normal: [0, 1, 0], size: 'l', link: 'table' }],
  collider: [{ type: 'cylinder', r: 1.1, h: TABLE.pivot, pos: [0, TABLE.pivot / 2, 0] }, { type: 'box', size: [0.62, 0.3, 0.45], pos: [0, 0.27, -1.05] }],
  links: TURNTABLE,
  // out of the pod's side: on a head's side its back would point into a wheel (B-036) – the back is its twin, taken only
  // when that faces up or the side faces the floor (then the pod is high above the wheels)
  port: [0.49, 0.27, -1.0], portDir: [1, 0, 0], twinPorts: [{ pos: [0, 0.22, -1.38], dir: [0, 0, -1] }, { pos: [-0.49, 0.27, -1.0], dir: [-1, 0, 0] }],
  sparkPoint: [0, 0.4, 1.0], smokePoint: [0, 0.5, -1.0],
  /** The turntable's meshes; the disk goes in the child named 'table'. */
  build(look) {
    const g = bakePiece('turntable', tableBaseShapes, look);
    g.add(linkGroup('table', TURNTABLE.table).add(bakePiece('turntable:table', tableDiskShapes, look)));
    return g;
  },
});

/*
 * Gripur (gripper), a parallel two-jaw gripper for boxes: a wide candy carriage on a metal wrist with a glowing ring,
 * a metal guide rail with a glowing seam on top, two hydraulic pistons on its face pushing out to the jaw housings at
 * its ends, and the claw family's gold hexagon with its glowing core in the middle. Two tall jaws with black rubber
 * pads inside swing on knuckle axles in the housings: they stay nearly upright as they open and close, so they clamp
 * a crate's flat sides (each jaw is its own moving piece, geared three times as strong as a claw finger: a crate is
 * heavy). A cable gland at the back, off the middle, and its twin on the front, under a piston: the cable takes
 * the one facing up or back (twinPorts). Paint: main = carriage and jaws; metal = wrist, rail, housings, knuckles,
 * pistons, tips, glands and bolts.
 */
const JAW_X = 1.15;                                     // the jaws' knuckles, this far out to each side

/** A gripper jaw link on the knuckle at side (1 = left, +X). Positive angles open it (it swings outward). */
const jaw = side => ({
  pos: [side * JAW_X, 0.6, 0], axis: [0, 0, -side], joint: 'finger', mass: 0.1, limits: [-0.1, 0.35], strength: 3,
  collider: [{ type: 'box', size: [0.44, 1.75, 0.7], pos: [-side * 0.08, 0.95, 0] }],
});
const GRIPPER = { jawL: jaw(1), jawR: jaw(-1) };

/** The carriage's fixed shapes: wrist and its light ring, carriage, rail and seam, housings, pistons, hexagon, bolts. */
function carriageShapes(paint) {
  const g = new Group(), chrome = metal('chrome');
  g.add(at(cylinder(0.42, 0.22, paint.metal, 12), 0, 0.11, 0));                         // wrist
  g.add(at(cylinder(0.38, 0.04, glow(CYAN, 3), 12), 0, 0.24, 0));                        // its light ring
  g.add(at(roundBox(2.0, 0.5, 0.78, paint.main, 0.16, 2), 0, 0.5, 0));                  // carriage
  g.add(at(box(1.7, 0.12, 0.3, paint.metal), 0, 0.79, 0));                               // guide rail
  g.add(at(box(1.4, 0.04, 0.32, glow(CYAN, 3)), 0, 0.79, 0));                            // its glowing seam
  for (const s of [1, -1]) {
    g.add(at(roundBox(0.34, 0.66, 0.9, paint.metal, 0.1, 1), s * JAW_X, 0.53, 0));     // jaw housing
    g.add(piston([s * 0.22, 0.5, 0.42], [s * 0.96, 0.5, 0.42], 0.07, paint.metal, chrome));   // the jaw's piston
  }
  g.add(at(cylinder(0.2, 0.05, metal('gold'), 6), 0, 0.5, 0.41, QUARTER, 0, 0));        // gold hexagon
  g.add(at(cylinder(0.12, 0.05, glow(CYAN, 3), 6), 0, 0.5, 0.43, QUARTER, 0, 0));       // its glowing core
  g.add(at(cylinder(0.1, 0.16, paint.metal, 8), 0.5, 0.5, -0.45, QUARTER, 0, 0));        // cable gland (power in), off to one side
  g.add(at(cylinder(0.1, 0.16, paint.metal, 8), -0.5, 0.33, 0.45, QUARTER, 0, 0));       // its twin on the front, under the piston
  g.add(bolts([[0.62, 0.64, 0.4, 'z'], [-0.62, 0.64, 0.4, 'z']], paint.metal, 0.08));
  return g;
}

/** One jaw's shapes round its knuckle: knuckle, candy jaw, rubber pad inside, metal tip, a grip light outside. */
function jawShapes(paint, side) {
  const g = new Group();
  g.add(at(cylinder(0.2, 0.96, paint.metal, 12), 0, 0, 0, QUARTER, 0, 0));               // knuckle axle
  g.add(at(roundBox(0.38, 1.56, 0.66, paint.main, 0.14, 2), -side * 0.06, 0.92, 0));     // jaw
  g.add(at(box(0.08, 1.0, 0.56, rubber()), -side * 0.27, 1.15, 0));                      // grip pad
  g.add(at(roundBox(0.44, 0.22, 0.7, paint.metal, 0.08, 1), -side * 0.06, 1.72, 0));    // tip
  g.add(at(box(0.04, 0.5, 0.08, glow(CYAN, 3)), side * 0.14, 1.05, 0.2));                // grip light, outside
  return g;
}

PARTS.add({
  id: 'gripper', family: 'tool', mass: 0.3, power: 'claw', level: 1, draw: 1,
  paint: { main: 'sapphire', metal: 'brass', stripe: null },
  size: [2.65, 2.45, 1.0],
  sockets: [],
  collider: [{ type: 'box', size: [2.6, 0.8, 0.9], pos: [0, 0.4, 0] }],
  keepClear: [{ type: 'box', size: [3.0, 2.1, 1.1], pos: [0, 1.85, 0] }],   // the jaws and what they clamp
  links: GRIPPER,
  // off the middle: under a face its cable goes down the head's side, not over it (B-036)
  port: [0.5, 0.5, -0.53], portDir: [0, 0, -1], twinPorts: [{ pos: [-0.5, 0.33, 0.53], dir: [0, 0, 1] }],
  sparkPoint: [0, 0.9, 0.3], smokePoint: [0, 0.8, -0.4],
  /** The gripper's meshes; each jaw goes in a child named like its link. */
  build(look) {
    const g = bakePiece('gripper', carriageShapes, look);
    for (const [name, side] of [['jawL', 1], ['jawR', -1]]) {
      g.add(linkGroup(name, GRIPPER[name]).add(bakePiece(`gripper:${name}`, paint => jawShapes(paint, side), look)));
    }
    return g;
  },
});

/*
 * Skófla (scoop), an unpowered bucket that pushes and carries balls: a metal mounting bracket, a candy back wall, a
 * candy floor sticking straight out from the socket with a rounded metal lip studded with round metal nubs, and two
 * stepped candy cheeks (tall at the back, low at the front, like a digger's bucket). Two pistons brace the back wall,
 * metal skid bars run under the floor and a glowing seam lines the inside crease. Its floor lies just under the
 * socket, so on a low body's front it skims the ground. Paint: main = back wall, floor and cheeks; metal = bracket,
 * lip, nubs, skids and pistons; stripe = across the back wall, inside the bucket.
 */
const SCOOP = { w: 2.3, deep: 1.7, floor: 0.15, top: -1.05, step: -0.4 };   // width, floor length; z of floor, wall top, cheek step
const SCOOP_WALL = { size: [SCOOP.w, 0.2, SCOOP.floor - SCOOP.top + 0.1], bevel: 0.08, run: 'z', face: 'y', loop: false };

/** The scoop's shapes. */
function scoopShapes(paint) {
  const g = new Group(), chrome = metal('chrome'), half = SCOOP.w / 2, mid = (SCOOP.floor + SCOOP.top) / 2;
  const wallY = 0.3, floorY = wallY + SCOOP.deep / 2, back = 0.8;                                    // back = how far the tall cheek reaches
  g.add(at(roundBox(0.9, 0.2, 0.5, paint.metal, 0.06, 1), 0, 0.1, -0.05));                         // bracket
  g.add(at(roundBox(...SCOOP_WALL.size, paint.main, SCOOP_WALL.bevel, 2), 0, wallY, mid));            // back wall
  g.add(at(roundBox(SCOOP.w, SCOOP.deep, 0.16, paint.main, 0.07, 2), 0, floorY, SCOOP.floor));      // floor
  g.add(at(roundBox(SCOOP.w + 0.04, 0.2, 0.24, paint.metal, 0.09, 1), 0, wallY + SCOOP.deep, SCOOP.floor - 0.02));   // lip
  g.add(bolts([-0.8, -0.4, 0, 0.4, 0.8].map(x => [x, wallY + SCOOP.deep + 0.1, SCOOP.floor - 0.02, 'y']), paint.metal, 0.1));   // its nubs
  g.add(at(box(SCOOP.w - 0.4, 0.04, 0.04, glow(CYAN, 3)), 0, wallY + 0.12, SCOOP.floor - 0.1));       // glowing seam in the crease
  for (const s of [1, -1]) {
    const x = s * (half - 0.08);
    g.add(at(roundBox(0.16, SCOOP.deep, SCOOP.floor - SCOOP.step, paint.main, 0.07, 1), x, floorY, (SCOOP.floor + SCOOP.step) / 2));   // low cheek
    g.add(at(roundBox(0.16, back, SCOOP.step - SCOOP.top + 0.1, paint.main, 0.07, 1), x, wallY + back / 2, (SCOOP.step + SCOOP.top) / 2 + 0.05));   // tall cheek
    g.add(at(box(0.12, SCOOP.deep - 0.2, 0.08, paint.metal), s * 0.6, floorY, SCOOP.floor + 0.12));       // skid bar under the floor
    g.add(piston([s * 0.35, 0.12, -0.25], [s * 0.6, wallY - 0.1, SCOOP.top + 0.25], 0.06, paint.metal, chrome));   // wall brace
  }
  return g;
}

PARTS.add({
  id: 'scoop', family: 'tool', mass: 0.3, power: 'none',
  paint: { main: 'citrine', metal: 'gunmetal', stripe: null },
  stripeZones: ['side'],
  size: [2.4, 2.15, 2.3],
  sockets: [],
  collider: [
    { type: 'box', size: [SCOOP.w, 0.4, SCOOP.floor - SCOOP.top + 0.1], pos: [0, 0.2, (SCOOP.floor + SCOOP.top) / 2] },    // bracket and back wall
    { type: 'box', size: [SCOOP.w, SCOOP.deep, 0.24], pos: [0, 0.3 + SCOOP.deep / 2, SCOOP.floor] },                    // floor and lip
    ...[1, -1].map(s => ({ type: 'box', size: [0.2, SCOOP.deep, SCOOP.floor - SCOOP.top], pos: [s * (SCOOP.w / 2 - 0.08), 0.3 + SCOOP.deep / 2, (SCOOP.floor + SCOOP.top) / 2] })),
  ],
  hitZone: { pos: [0, 1.2, SCOOP.floor], r: 1.1 },
  keepClear: [{ type: 'box', size: [SCOOP.w - 0.3, SCOOP.deep, SCOOP.floor - SCOOP.top], pos: [0, 0.3 + SCOOP.deep / 2, (SCOOP.floor + SCOOP.top) / 2 - 0.1] }],   // inside the bucket
  /** The scoop's meshes (no moving pieces). */
  build(look) {
    const g = bakePiece('scoop', scoopShapes, look);
    if (look.stripe) g.add(at(stripes(look.pattern, look.stripe, SCOOP_WALL), 0, 0.3, (SCOOP.floor + SCOOP.top) / 2));
    return g;
  },
});

/*
 * Flipi (flipper), a fight tool: a strong, fast servo in a candy housing swings a big candy plate on a metal hinge.
 * At rest the plate lies folded against the housing (on a robot's front it stands up like a shield); arm down swings
 * it out and on down until its lip is just over the floor – a low ramp that gets under whatever drives at it – and
 * arm up snaps it back hard, like a burst of air, so whatever is on it is tipped up or flipped over. Its servo is
 * geared twelve times as fast and three times as strong as a Servó, and wants ⚡2 (D-115): on a battery box it snaps
 * at half speed (it lifts a robot's front, tips a light one), on a Hleðslupakki it really flips. Metal rails, a rounded
 * metal lip and two glowing slots on the plate, hinge cheeks and pistons on the housing, a cable gland at its back and
 * one at its front (the cable takes the one facing up or back, twinPorts). Paint: main = housing and plate; metal =
 * hinge, cheeks, rails, lip, pistons, glands and bolts; stripe = along the plate.
 */
const HINGE = [0, 0.62, 0.12];                         // the plate's hinge (it turns about the part's X axis)
const PLATE = { size: [1.9, 0.18, 2.0], bevel: 0.08, run: 'z', face: 'y', loop: false };

/** The flipper's fixed shapes: housing, hinge cheeks, side pistons, glowing seam, glands, bolts. */
function flipperBaseShapes(paint) {
  const g = new Group(), chrome = metal('chrome');
  g.add(at(roundBox(1.4, 0.44, 1.0, paint.main, 0.16, 2), 0, 0.22, -0.3));               // housing
  for (const s of [1, -1]) {
    g.add(at(roundBox(0.16, 0.5, 0.44, paint.metal, 0.06, 1), s * 0.62, 0.55, HINGE[2]));   // hinge cheek
    g.add(piston([s * 0.78, 0.16, -0.72], [s * 0.78, 0.52, -0.02], 0.07, paint.metal, chrome));   // ram up to the hinge
  }
  g.add(at(box(1.0, 0.04, 0.5, glow(CYAN, 2)), 0, 0.445, -0.4));                        // glowing seam on top
  for (const z of [-0.86, 0.29]) g.add(at(cylinder(0.1, 0.18, paint.metal, 8), 0, 0.22, z, QUARTER, 0, 0));   // cable glands (power in), back and front
  g.add(bolts([[0.5, 0.44, -0.7], [-0.5, 0.44, -0.7], [0.5, 0.44, 0.05], [-0.5, 0.44, 0.05]], paint.metal, 0.08));
  return g;
}

/** The plate's shapes round its hinge: knuckle, plate, rails, lip, glowing slots, bolts. */
function flipperPlateShapes(paint) {
  const g = new Group(), z = -PLATE.size[2] / 2 + 0.05;
  g.add(at(cylinder(0.17, 1.06, paint.metal, 12), 0, 0, 0, 0, 0, QUARTER));              // hinge knuckle
  g.add(at(roundBox(...PLATE.size, paint.main, PLATE.bevel, 2), 0, 0, z));               // plate
  for (const s of [1, -1]) g.add(at(box(0.16, 0.08, 1.7, paint.metal), s * 0.72, 0.1, z));   // rails
  g.add(at(roundBox(1.94, 0.24, 0.22, paint.metal, 0.1, 1), 0, 0, z - 0.95));            // lip
  for (const s of [1, -1]) g.add(at(box(0.36, 0.03, 0.08, glow(CYAN, 3)), s * 0.3, 0.1, -0.35));   // glowing slots
  g.add(bolts([[0.4, 0.1, -1.6], [-0.4, 0.1, -1.6], [0.4, 0.1, -0.7], [-0.4, 0.1, -0.7]], paint.metal, 0.07));
  return g;
}

const FLIPPER = {
  plate: {
    pos: HINGE, axis: [1, 0, 0], joint: 'servo', mass: 0.25, limits: [0, 2.2], speed: 12, strength: 3,
    collider: [{ type: 'box', size: [1.94, 0.24, 2.1], pos: [0, 0, -PLATE.size[2] / 2 + 0.01] }],
  },
};
PARTS.add({
  id: 'flipper', family: 'tool', mass: 0.45, power: 'servo', level: 2, draw: 2,
  paint: { main: 'ruby', metal: 'gunmetal', stripe: null },
  stripeZones: ['top'],
  size: [2.0, 0.8, 3.95],
  sockets: [],
  collider: [{ type: 'box', size: [1.4, 0.5, 1.0], pos: [0, 0.25, -0.3] }],
  links: FLIPPER,
  port: [0, 0.22, -0.95], portDir: [0, 0, -1], twinPorts: [{ pos: [0, 0.22, 0.38], dir: [0, 0, 1] }],
  sparkPoint: [0, 0.5, 0.1], smokePoint: [0, 0.4, -0.7],
  hitZone: { link: 'plate', pos: [0, 0.1, -1.0], r: 1.1 },
  /** The flipper's meshes; the plate goes in the child named 'plate'. */
  build(look) {
    const g = bakePiece('flipper', flipperBaseShapes, look);
    const plate = linkGroup('plate', FLIPPER.plate).add(bakePiece('flipper:plate', flipperPlateShapes, look));
    if (look.stripe) plate.add(at(stripes(look.pattern, look.stripe, PLATE), 0, 0, -PLATE.size[2] / 2 + 0.05));
    return g.add(plate);
  },
});

/*
 * Snúður (spinner), a fight tool: a motor drum with cooling fins and a glowing ring on a bolted flange spins a fat
 * candy bar with metal end caps wrapped in round black rubber bumpers – it bonks things away, nothing cuts. It spins
 * by itself while it has power (pull its wire out to stop it). A cable gland at the back and one at the front: the
 * cable takes the one facing up or back (twinPorts). Paint: main = motor drum and bar; metal = flange, fins, hub, end
 * caps, glands and bolts; stripe = along the bar.
 */
const ROTOR = 0.42;                                     // the rotor's pivot, above the socket
const BAR = { size: [1.44, 0.26, 0.46], bevel: 0.1, run: 'x', face: 'y', loop: false };
const END = 0.72;                                       // the bumpers' middles, this far out from the axle

/** The spinner's fixed shapes: flange, motor drum, fins, light ring, glands, bolts. */
function spinnerBaseShapes(paint) {
  const g = new Group();
  g.add(at(roundCylinder(0.52, 0.1, paint.metal, 0.04, 12), 0, 0.05, 0));                // flange
  g.add(at(roundCylinder(0.38, 0.28, paint.main, 0.07, 16), 0, 0.24, 0));                // motor drum
  for (let i = 0; i < 6; i++) {                                                            // cooling fins
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    g.add(at(box(0.12, 0.22, 0.05, paint.metal), Math.cos(a) * 0.42, 0.22, Math.sin(a) * 0.42, 0, -a, 0));
  }
  g.add(at(cylinder(0.41, 0.03, glow(CYAN, 3), 16), 0, 0.38, 0));                        // light ring
  for (const z of [-0.46, 0.46]) g.add(at(cylinder(0.09, 0.16, paint.metal, 8), 0, 0.2, z, QUARTER, 0, 0));   // cable glands (power in), back and front
  g.add(bolts([[0.36, 0.1, 0.36], [-0.36, 0.1, 0.36], [0.36, 0.1, -0.36], [-0.36, 0.1, -0.36]], paint.metal, 0.08));
  return g;
}

/** The rotor's shapes round its pivot: hub, bar, end caps with rubber bumpers, gold cap with a glowing core, bolts. */
function rotorShapes(paint) {
  const g = new Group(), y = 0.16, dark = rubber();
  g.add(at(cylinder(0.3, 0.22, paint.metal, 16), 0, 0.11, 0));                           // hub
  g.add(at(roundBox(...BAR.size, paint.main, BAR.bevel, 2), 0, y, 0));                   // bar
  for (const s of [1, -1]) {
    g.add(at(cylinder(0.2, 0.36, paint.metal, 12), s * END, y, 0));                       // end cap
    g.add(at(tyre(0.28, 0.3, dark, 16), s * END, y, 0));                                    // rubber bumper round it
  }
  g.add(at(cylinder(0.17, 0.04, metal('gold'), 6), 0, y + 0.15, 0));                      // gold cap
  g.add(at(cylinder(0.1, 0.04, glow(CYAN, 3), 6), 0, y + 0.17, 0));                       // its glowing core
  g.add(bolts([[0.4, y + 0.13, 0], [-0.4, y + 0.13, 0]], paint.metal, 0.07));
  return g;
}

const SPINNER = {
  rotor: {
    pos: [0, ROTOR, 0], axis: [0, 1, 0], joint: 'spin', mass: 0.3,
    collider: [
      { type: 'box', size: [2 * END, 0.3, 0.46], pos: [0, 0.16, 0] },
      ...[1, -1].map(s => ({ type: 'cylinder', r: 0.28, h: 0.34, pos: [s * END, 0.16, 0] })),
    ],
  },
};
PARTS.add({
  id: 'spinner', family: 'tool', mass: 0.3, power: 'tool', level: 1, draw: 1,
  paint: { main: 'amethyst', metal: 'steel', stripe: null },
  stripeZones: ['top'],
  size: [2.05, 0.8, 1.1],
  sockets: [],
  collider: [{ type: 'cylinder', r: 0.5, h: ROTOR, pos: [0, ROTOR / 2, 0] }],
  links: SPINNER,
  port: [0, 0.2, -0.55], portDir: [0, 0, -1], twinPorts: [{ pos: [0, 0.2, 0.55], dir: [0, 0, 1] }],
  sparkPoint: [0, 0.6, 0.4], smokePoint: [0, 0.3, -0.4],
  hitZone: { link: 'rotor', pos: [0, 0.16, 0], r: 1.0 },
  /** The spinner's meshes; the rotor goes in the child named 'rotor'. */
  build(look) {
    const g = bakePiece('spinner', spinnerBaseShapes, look);
    const rotor = linkGroup('rotor', SPINNER.rotor).add(bakePiece('spinner:rotor', rotorShapes, look));
    if (look.stripe) rotor.add(at(stripes(look.pattern, look.stripe, BAR), 0, 0.16, 0));
    return g.add(rotor);
  },
});

/*
 * Sláttuvél (mower), a garden tool for a robot's front: a candy dome on a rubber bumper ring hides a blade of three
 * paddles that spins by itself while it has power (pull its wire out to stop it). A pinwheel cap on top of the
 * dome spins with the blade, so he can see it is on; grass clippings leave by the chute on its right. A chunky boom
 * holds the dome out in front of the robot and low over the floor, braced by two pistons. Its blade cuts the grass of
 * the test hall's garden – and a flower, if it goes over one (src/sim/garden.js). Nothing sharp shows: the dome and its
 * bumper cover the blade all round, like a real mower's deck.
 * Drawn upright (frontUp turns it): on a front socket (turn 0) the boom points forward and the dome hangs below it, its
 * blade 0.3 above the floor under the 3-wheeler. A cable gland on top of the boom and one out of each of its sides (the
 * cable takes the one facing up or back, twinPorts). Paint: main = dome, boom and pinwheel cap; metal = mount plate,
 * neck, pistons, chute, blade, hub, glands and bolts; stripe = along the top of the boom.
 */
const MOW = { z: 1.35, blade: -0.95, r: 1.05 };          // the dome's middle (forward of the socket), the blade's height (under it)
const MOW_BOOM = { size: [0.62, 0.22, 0.75], bevel: 0.08, run: 'z', face: 'y', loop: false };
const MOW_BOOM_AT = [0, 0.02, 0.555];

/** The mower's fixed shapes, upright: mount plate, boom, neck, pistons, dome on its bumper ring, chute, glands, bolts. */
function mowerShapes(paint) {
  const g = new Group(), deck = new Group(), chrome = metal('chrome');
  g.add(at(roundBox(0.9, 0.7, 0.18, paint.metal, 0.06, 1), 0, 0, 0.09));                    // mount plate
  g.add(at(roundBox(...MOW_BOOM.size, paint.main, MOW_BOOM.bevel, 1), ...MOW_BOOM_AT));      // boom
  g.add(rod([0, -0.05, 0.8], [0, -0.55, 0.8], 0.15, paint.metal, 12));                      // neck down to the dome
  for (const s of [1, -1]) g.add(piston([s * 0.32, -0.25, 0.2], [s * 0.6, -0.58, 1.02], 0.07, paint.metal, chrome));
  g.add(at(cylinder(0.09, 0.14, paint.metal, 8), 0.2, 0.14, 0.35));                         // cable gland (power in)
  for (const s of [1, -1]) g.add(at(cylinder(0.09, 0.14, paint.metal, 8), s * 0.37, 0.02, 0.45, 0, 0, QUARTER));   // its twins, out of the boom's sides
  g.add(bolts([[0.3, 0.22, 0.18, 'z'], [-0.3, 0.22, 0.18, 'z'], [0.3, -0.22, 0.18, 'z'], [-0.3, -0.22, 0.18, 'z']], paint.metal, 0.08));
  // the dome round the blade (its own space: y = 0 at the blade): a candy shell open below, on a rubber bumper ring
  deck.add(lathe([[0, 0.3], [0.92, 0.08], [0.96, -0.15], [1.04, -0.15], [1.08, -0.05], [1.08, 0.14], [1.0, 0.28], [0.76, 0.42], [0.36, 0.5], [0, 0.51]], paint.main, 18));
  deck.add(at(tyre(1.12, 0.14, rubber(), 14), 0, -0.1, 0));                                // bumper ring
  deck.add(at(roundBox(0.34, 0.22, 0.5, paint.metal, 0.08, 1), -1.0, -0.02, -0.2, 0, 0.35, 0));   // clippings chute
  deck.add(at(cylinder(0.36, 0.02, glow(CYAN, 3), 20), 0, 0.515, 0));                       // glowing ring under the cap
  g.add(at(deck, 0, MOW.blade, MOW.z));
  return frontUp(g);
}

/** The blade's shapes round its pivot, upright: hub, three paddles, and the stalk up to the pinwheel cap on the dome. */
function mowBladeShapes(paint) {
  const g = new Group();
  g.add(cylinder(0.2, 0.1, paint.metal, 6));                                               // hub (six-sided: hidden under the dome)
  for (let i = 0; i < 3; i++) {                                                            // paddles (hidden under the dome)
    const a = i * 2 * Math.PI / 3;
    g.add(at(box(0.72, 0.05, 0.2, paint.metal), Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5, 0, a, 0));
  }
  g.add(at(cylinder(0.06, 0.56, paint.metal, 8), 0, 0.28, 0));                             // stalk
  g.add(at(roundCylinder(0.28, 0.08, paint.main, 0.03, 16), 0, 0.56, 0));                  // pinwheel cap
  for (let i = 0; i < 3; i++) g.add(at(box(0.24, 0.03, 0.07, glow(CYAN, 3)), 0, 0.61, 0, 0, i * Math.PI / 3, 0));   // its glowing spokes
  g.add(at(cylinder(0.07, 0.04, metal('gold'), 6), 0, 0.62, 0));
  return frontUp(g);
}

const MOWER = {
  blade: {
    pos: [0, MOW.z, -MOW.blade], axis: [0, 0, -1], joint: 'spin', mass: 0.15,
    collider: [{ type: 'cylinder', r: 0.88, h: 0.06, rot: [QUARTER, 0, 0] }],
  },
};
PARTS.add({
  id: 'mower', family: 'tool', mass: 0.5, power: 'tool', level: 1, draw: 1,
  paint: { main: 'topaz', metal: 'steel', stripe: null },
  stripeZones: ['top'],
  size: [2.4, 2.5, 2.3],
  sockets: [],
  collider: [
    { type: 'box', size: [0.9, 0.18, 0.7], pos: [0, 0.09, 0] },                                       // mount plate
    { type: 'box', size: [0.62, 0.75, 0.22], pos: [0, MOW_BOOM_AT[2], -MOW_BOOM_AT[1]] },            // boom
    { type: 'cylinder', r: 1.09, h: 0.75, pos: [0, MOW.z, -MOW.blade - 0.22], rot: [QUARTER, 0, 0], friction: 0.1 },   // dome: a smooth skid
  ],
  links: MOWER,
  mows: { link: 'blade', r: 0.9 },
  keepClear: [{ type: 'cylinder', r: 1.15, h: 0.9, pos: [0, MOW.z, -MOW.blade - 0.25], rot: [QUARTER, 0, 0] }],
  port: [0.2, 0.35, -0.21], portDir: [0, 0, -1], twinPorts: [{ pos: [-0.44, 0.45, -0.02], dir: [-1, 0, 0] }, { pos: [0.44, 0.45, -0.02], dir: [1, 0, 0] }],
  sparkPoint: [0, MOW.z, -MOW.blade - 0.6], smokePoint: [-1.0, MOW.z - 0.2, -MOW.blade],
  /** The mower's meshes; the blade goes in the child named 'blade'. */
  build(look) {
    const g = bakePiece('mower', mowerShapes, look);
    const blade = linkGroup('blade', MOWER.blade).add(bakePiece('mower:blade', mowBladeShapes, look));
    if (look.stripe) g.add(frontUp(at(stripes(look.pattern, look.stripe, MOW_BOOM), ...MOW_BOOM_AT)));
    return g.add(blade);
  },
});

/*
 * Lyftigaffall (a lifting fork, chapter 5's reward): a crane fork – a candy carriage with two thick polished metal
 * tines, hung from a tall C-shaped hanger on a free hinge (joint 'hang', no limits). On an arm (turned a quarter, as the
 * claw is) the hinge lies across the robot, so the fork hangs straight below it whichever way the arm points: the tines
 * stay level while the arm lifts, as a forklift's do. The hinge sits at the end of a jib that bends down from the socket
 * (a swan neck), so lifted, the crate hangs clear ahead of the arm instead of bumping into it. Anywhere else it hangs
 * as physics lets it (on a low front its tines meet the floor and it pushes). The hinge is right over a carried crate's middle,
 * so the fork hangs level empty and loaded, and the top beam clears a crate. The tines end in thin sloped chisel tips.
 * A crate at the tips of the lowered fork is scooped onto the tines when the arm lifts, and one set down stays put
 * while the tines slide out (src/sim/grab.js: the `fork` field). No power. Drawn upright (frontUp turns it).
 * Chunky toy blocks, not pipes: a square jib, a metal elbow block, a square neck with a light strip, a square beam and
 * mast meeting at a metal corner block. Paint:
 * main = jib, neck, beam, mast and carriage; metal = flange, elbow, clevis, knuckle, corner block, tines, chisel tips and
 * bolts; stripe =
 * across the carriage's front.
 */
const FORK = {
  pivot: 1.42,        // the hinge, this far out from the socket …
  knee: 1.1,          // … and this far below it (the swan neck)
  drop: 3.0,          // the tines' tops, this far below the hinge (a crate, 2 tall, fits well under the beam)
  back: -1.0,         // the carriage's front, this far behind the hinge (forward is +z, drawn upright)
  reach: 1.2,         // the tine tips, this far ahead of the hinge
  tineX: 0.5,         // the tines' middles, this far to each side
  tineW: 0.36, tineT: 0.2,   // a tine's width and thickness
  tip: 0.7,           // its chisel tip's length
  chisel: 0.02,       // the chisel plate's thickness
};
const FORK_SLOPE = Math.atan2(FORK.tineT - FORK.chisel, FORK.tip);   // the chisel's slope: its top meets the tine's top
const FORK_LOW = -FORK.drop - FORK.tineT;                              // the tines' undersides, below the hinge
const CARRIAGE = { size: /** @type {Vec3} */ ([1.8, 0.95, 0.22]), bevel: 0.08, run: 'x', face: 'z', loop: false };   // (and its stripes' zone)
const CARRIAGE_MID = [FORK_LOW + CARRIAGE.size[1] / 2, FORK.back - 0.11];   // its middle [y, z] from the hinge: its front is the tines' back end
const BEAM = { y: -0.25, h: 0.36, z0: FORK.back - 0.36, z1: 0.25 };   // the hanger's top beam, over the crate
const SEAT = [-FORK.drop + 1.02, FORK.back + 1.05];                   // a crate's middle on the tines, against the carriage [y, z]
const SLICK = 0.02;                // the tines are polished: they slide out from under a crate set down without dragging it along

/**
 * A box shape drawn upright ([w, h, d] at [x, y, z], tilted `tilt` radians about x) as a collider in the part's own
 * space – the same quarter turn about x that frontUp gives the drawing.
 * @param {Vec3} size
 * @param {Vec3} pos
 * @param {number} [tilt]
 * @returns {Collider}
 */
const uprightBox = (size, [x, y, z], tilt = 0) => ({ type: 'box', size, pos: [x, z, -y], rot: [tilt - QUARTER, 0, 0] });

/** Where a chisel tip's plate lies, drawn upright round the hinge: its middle [y, z]. Its front bottom edge is at the tines' undersides. */
function chiselMid() {
  const half = FORK.tip / Math.cos(FORK_SLOPE) / 2, s = Math.sin(FORK_SLOPE), c = Math.cos(FORK_SLOPE);
  return [FORK_LOW + half * s + (FORK.chisel / 2) * c, FORK.reach - half * c + (FORK.chisel / 2) * s];
}

/**
 * The fork's fixed shapes, upright: the flange on the socket, the candy jib with its light ring, the candy neck bending
 * down to the hinge, the metal clevis round the hinge pin.
 */
function forkMountShapes(paint) {
  const g = new Group(), jib = FORK.pivot - 0.15;
  g.add(at(roundCylinder(0.42, 0.18, paint.metal, 0.06, 12), 0, 0, 0.09, QUARTER, 0, 0));   // flange
  g.add(at(roundBox(0.8, 0.66, jib, paint.main, 0.09, 1), 0, 0, 0.15 + jib / 2));             // jib: a chunky beam
  g.add(at(cylinder(0.33, 0.04, glow(CYAN, 2), 12), 0, 0, 0.24, QUARTER, 0, 0));             // its light ring
  g.add(at(box(0.86, 0.86, 0.86, paint.metal), 0, 0, FORK.pivot));                  // the elbow block where the jib turns down
  g.add(at(roundBox(0.66, FORK.knee - 0.3, 0.62, paint.main, 0.09, 1), 0, -FORK.knee / 2 - 0.05, FORK.pivot));   // neck down to the hinge
  g.add(at(box(0.04, FORK.knee - 0.8, 0.07, glow(CYAN, 2)), 0.335, -FORK.knee / 2 - 0.05, FORK.pivot));   // a light strip down its side
  for (const s of [1, -1]) g.add(at(box(0.14, 0.62, 0.56, paint.metal), s * 0.29, -FORK.knee, FORK.pivot));   // clevis cheek
  g.add(at(cylinder(0.08, 0.78, paint.metal, 8), 0, -FORK.knee, FORK.pivot, 0, 0, QUARTER));          // hinge pin
  return frontUp(g);
}

/**
 * The hanging fork's shapes round its hinge, upright: the knuckle with glowing ends, the top beam, the mast down to the
 * carriage, the carriage with its top rail, glowing seam and gold hexagon, and two L-shaped metal tines (a shank up
 * the carriage, the tine and its chisel tip), bolts.
 */
function forkHangerShapes(paint) {
  const g = new Group(), chrome = metal('chrome');
  g.add(at(cylinder(0.27, 0.46, paint.metal, 10), 0, 0, 0, 0, 0, QUARTER));                  // knuckle
  for (const s of [1, -1]) g.add(at(cylinder(0.15, 0.02, glow(CYAN, 3), 6), s * 0.235, 0, 0, 0, 0, QUARTER));   // its glowing ends
  g.add(at(roundBox(0.66, BEAM.h, BEAM.z1 - BEAM.z0, paint.main, 0.08, 1), 0, BEAM.y, (BEAM.z0 + BEAM.z1) / 2));   // top beam
  const [, ch] = CARRIAGE.size, [cy, cz] = CARRIAGE_MID, mastTop = BEAM.y - BEAM.h / 2 + 0.05, mastLow = FORK_LOW + ch;
  g.add(at(roundBox(0.66, mastTop - mastLow + 0.1, 0.44, paint.main, 0.08, 1), 0, (mastTop + mastLow) / 2, FORK.back - 0.2));   // mast
  g.add(at(box(0.8, 0.6, 0.6, paint.metal), 0, BEAM.y, BEAM.z0 + 0.3));                 // the corner block where the beam meets it
  g.add(at(box(0.04, mastTop - mastLow - 0.5, 0.07, glow(CYAN, 2)), 0.335, (mastTop + mastLow) / 2, FORK.back - 0.2));   // a light strip down its side
  g.add(piston([0, BEAM.y - 0.1, BEAM.z0 + 0.5], [0, mastLow + 0.2, FORK.back - 0.32], 0.07, paint.metal, chrome));   // brace, behind the mast
  g.add(at(roundBox(...CARRIAGE.size, paint.main, CARRIAGE.bevel, 1), 0, cy, cz));                                // carriage
  g.add(at(roundBox(1.9, 0.14, 0.3, paint.metal, 0.06, 1), 0, FORK_LOW + ch - 0.02, cz));                         // its top rail
  g.add(at(box(1.3, 0.04, 0.05, glow(CYAN, 3)), 0, FORK_LOW + ch - 0.2, FORK.back + 0.01));             // glowing seam under it
  g.add(at(cylinder(0.17, 0.05, metal('gold'), 6), 0, FORK_LOW + ch - 0.48, FORK.back + 0.02, QUARTER, 0, 0));   // gold hexagon
  g.add(at(cylinder(0.1, 0.05, glow(CYAN, 3), 6), 0, FORK_LOW + ch - 0.48, FORK.back + 0.04, QUARTER, 0, 0));    // its glowing core
  const [my, mz] = chiselMid(), flat = FORK.reach - FORK.tip - FORK.back;
  for (const s of [1, -1]) {
    const x = s * FORK.tineX;
    g.add(at(roundBox(FORK.tineW, ch - 0.1, 0.16, paint.metal, 0.06, 1), x, FORK_LOW + (ch - 0.1) / 2, FORK.back + 0.08));   // shank up the carriage
    g.add(at(roundBox(FORK.tineW, FORK.tineT, flat, paint.metal, 0.07, 1), x, FORK_LOW + FORK.tineT / 2, FORK.back + flat / 2));   // tine
    g.add(at(box(FORK.tineW, FORK.chisel, FORK.tip / Math.cos(FORK_SLOPE), paint.metal), x, my, mz, FORK_SLOPE, 0, 0));   // chisel tip
  }
  g.add(bolts([[0.62, cy + 0.2, FORK.back + 0.01, 'z'], [-0.62, cy + 0.2, FORK.back + 0.01, 'z'], [0.17, BEAM.y + BEAM.h / 2, -0.5, 'y'], [-0.17, BEAM.y + BEAM.h / 2, -0.5, 'y']], paint.metal, 0.08));
  return frontUp(g);
}

const LIFTER = {
  hanger: {
    // drawn upright the hinge is at y = -knee, z = pivot: in the part's own space [0, pivot, knee]
    pos: [0, FORK.pivot, FORK.knee], axis: [1, 0, 0], joint: 'hang', mass: 0.4,
    collider: [
      uprightBox([0.5, 0.7, BEAM.z1 - BEAM.z0], [0, -0.13, (BEAM.z0 + BEAM.z1) / 2]),                                // knuckle and beam
      uprightBox([CARRIAGE.size[0], CARRIAGE.size[1], 0.38], [0, CARRIAGE_MID[0], FORK.back - 0.03]),                // carriage and the tines' shanks
      ...[1, -1].flatMap(s => [
        { ...uprightBox([FORK.tineW, FORK.tineT, FORK.reach - FORK.tip - FORK.back], [s * FORK.tineX, FORK_LOW + FORK.tineT / 2, (FORK.reach - FORK.tip + FORK.back) / 2]), friction: SLICK },   // tine
        { ...uprightBox([FORK.tineW, FORK.chisel, FORK.tip / Math.cos(FORK_SLOPE)], [s * FORK.tineX, ...chiselMid()], FORK_SLOPE), friction: SLICK },   // chisel tip
      ]),
    ],
  },
};
PARTS.add({
  id: 'lifter-fork', family: 'tool', mass: 0.25, power: 'none',
  paint: { main: 'amber', metal: 'steel', stripe: null },
  stripeZones: ['face'],
  size: [1.95, FORK.pivot + FORK.reach + 0.05, Math.round(200 * (FORK.knee - FORK_LOW + 0.05)) / 100],
  sockets: [],
  collider: [
    uprightBox([0.84, 0.84, FORK.pivot + 0.2], [0, 0, (FORK.pivot + 0.2) / 2]),                                     // flange and jib
    uprightBox([0.62, FORK.knee + 0.35, 0.62], [0, (0.35 - FORK.knee) / 2, FORK.pivot]),                            // neck and clevis
  ],
  links: LIFTER,
  // where a crate's middle sits on the tines and the way they point (src/sim/grab.js scoops a crate onto them)
  fork: { link: 'hanger', seat: [0, FORK.pivot + SEAT[1], FORK.knee - SEAT[0]], ahead: [0, 1, 0] },
  // in a fight: the fork's hit place is the middle of its tines (what it gets under), round the hinge
  hitZone: { link: 'hanger', pos: [0, SEAT[1], -SEAT[0]], r: 1.1 },
  // where the crate rides, between the tines and the beam
  keepClear: [uprightBox([1.9, FORK.drop - 0.5, FORK.reach - FORK.back], [0, -FORK.knee - FORK.drop / 2 - 0.25, FORK.pivot + (FORK.reach + FORK.back) / 2])],
  /** The fork's meshes; the hanging fork goes in the child named 'hanger'. */
  build(look) {
    const g = bakePiece('lifter-fork', forkMountShapes, look);
    const hanger = linkGroup('hanger', LIFTER.hanger).add(bakePiece('lifter-fork:hanger', forkHangerShapes, look));
    if (look.stripe) hanger.add(frontUp(at(stripes(look.pattern, look.stripe, CARRIAGE), 0, ...CARRIAGE_MID)));
    return g.add(hanger);
  },
});

/*
 * Lóð (a weight): a heavy candy ingot to make a robot steady – put it low and the robot is hard to tip, put it high
 * and it wobbles (physics decides; the weight view shows its centre of weight move). A stepped block on a metal foot
 * with a metal band round its waist, a round metal weight boss on its front and back, a fat carry handle out of each
 * end and a round metal pad on top: a socket, so another Lóð (or anything) stacks on it. No power. Its weight sits in
 * one collider round the block, so the weight view and the physics put it where it looks. Paint: main = the block;
 * metal = foot, band, bosses, handles, top pad and bolts; stripe = over the top step from front to back.
 */
const INGOT = { size: /** @type {Vec3} */ ([1.1, 0.18, 0.72]), bevel: 0.07, run: 'z', face: 'y' };   // the top step (and its stripes' zone)
const INGOT_TOP = 0.74;                    // the middle of the top step
const INGOT_PAD = 0.86;                    // the top of the pad on it: the socket

/** The Lóð's shapes: foot, block, top step, band, bosses, handles, top pad, bolts. */
function ballastShapes(paint) {
  const g = new Group();
  g.add(at(roundBox(1.5, 0.14, 1.04, paint.metal, 0.06, 1), 0, 0.07, 0));                 // foot
  g.add(at(roundBox(1.4, 0.52, 0.94, paint.main, 0.16, 2), 0, 0.4, 0));                    // block
  g.add(at(roundBox(...INGOT.size, paint.main, INGOT.bevel, 2), 0, INGOT_TOP, 0));         // top step
  g.add(at(roundBox(1.44, 0.1, 0.98, paint.metal, 0.04, 1), 0, 0.42, 0));                  // band round its waist
  for (const s of [1, -1]) {
    g.add(at(roundCylinder(0.17, 0.1, paint.metal, 0.03, 12), 0, 0.42, s * 0.5, QUARTER, 0, 0));      // weight boss
    g.add(at(ring(0.24, 0.075, paint.metal, 8, Math.PI), s * 0.7, 0.42, 0, 0, s * QUARTER, 0));      // carry handle
  }
  g.add(at(cylinder(0.3, 0.05, paint.metal, 16), 0, INGOT_PAD - 0.025, 0));                // top pad
  g.add(bolts([[0.44, 0.83, 0.25], [-0.44, 0.83, 0.25], [0.44, 0.83, -0.25], [-0.44, 0.83, -0.25]], paint.metal, 0.07));
  return g;
}

PARTS.add({
  id: 'ballast', family: 'tool', tab: 'chassis', mass: 2, power: 'none',
  paint: { main: 'onyx', metal: 'brass', stripe: null },
  stripeZones: ['top'],
  size: [2.0, 0.9, 1.1],
  sockets: [{ id: 'top', pos: [0, INGOT_PAD, 0], normal: [0, 1, 0], size: 'm' }],
  collider: [{ type: 'box', size: [1.6, 0.86, 1.0], pos: [0, 0.43, 0] }],
  /** The Lóð's meshes (no moving pieces); its stripes lie over the top step. */
  build(look) {
    const g = bakePiece('ballast', ballastShapes, look);
    if (look.stripe) g.add(at(stripes(look.pattern, look.stripe, INGOT), 0, INGOT_TOP, 0));
    return g;
  },
});

/*
 * Brynja (an armour wedge) for a robot's front: a wide candy plate sloping from a metal beam at the socket down to a
 * rounded metal lip just above the floor, on two pistons, with metal skid rails along it, fins along its edges and
 * rivets along its top. A robot driven at it – a flipper's low plate, a caster, a bumper – rides up it instead of
 * getting under (the plate and lip are smooth: low friction), and it gets under a robot it drives into; a crate it
 * pushes along in front of it. Made for the ready 3-wheeler: on its front (or, turned, on its sides) the lip skims the
 * floor; on a lower socket it props the robot's nose up, on a higher one it hangs above the floor (physics decides).
 * No power. Drawn upright (frontUp turns it); on a side, turn it a quarter so the slope points down. Paint: main = the
 * plate; metal = beam, hinge, lip, rails, fins, pistons and rivets; stripe = down the plate.
 */
const WEDGE = { slope: Math.PI / 6, top: [0.05, 0.3], lip: [-1.13, 2.34], lipR: 0.11 };   // its angle; [y, z] of the plate's top edge and its lip
const WEDGE_PLATE = {
  size: /** @type {Vec3} */ ([2.8, 0.16, Math.hypot(WEDGE.top[0] - WEDGE.lip[0], WEDGE.lip[1] - WEDGE.top[1])]),
  bevel: 0.06, run: 'z', face: 'y', loop: false,
};
const WEDGE_MID = [0, (WEDGE.top[0] + WEDGE.lip[0]) / 2, (WEDGE.top[1] + WEDGE.lip[1]) / 2];   // the plate's middle, upright

/** The wedge's shapes, upright: beam, hinge, lip, pistons, and the plate with its skid rails, edge fins and rivets. */
function wedgeShapes(paint) {
  const g = new Group(), [w, , len] = WEDGE_PLATE.size;
  g.add(at(roundBox(2.4, 0.5, 0.3, paint.metal, 0.08, 1), 0, 0, 0.15));                    // beam on the socket
  g.add(at(cylinder(0.14, w, paint.metal, 12), 0, ...WEDGE.top, 0, 0, QUARTER));           // hinge along its top
  g.add(at(cylinder(WEDGE.lipR, w + 0.1, paint.metal, 12), 0, ...WEDGE.lip, 0, 0, QUARTER));   // lip
  for (const s of [1, -1]) g.add(piston([s * 0.8, -0.2, 0.12], [s * 0.8, -0.62, 1.25], 0.07, paint.metal, metal('chrome')));
  // the plate and what lies on it, in its own space: y = out of its top, z = down the slope
  const deck = at(new Group(), ...WEDGE_MID, WEDGE.slope, 0, 0);
  deck.add(roundBox(...WEDGE_PLATE.size, paint.main, WEDGE_PLATE.bevel, 2));                 // plate
  for (const s of [1, -1]) {
    deck.add(at(box(0.12, 0.08, len - 0.5, paint.metal), s * 0.75, 0.1, 0.1));              // skid rail
    deck.add(at(roundBox(0.1, 0.34, len - 0.2, paint.metal, 0.04, 1), s * (w / 2 + 0.05), 0.06, 0));   // edge fin
  }
  deck.add(bolts([-1.0, -0.5, 0, 0.5, 1.0].map(x => [x, 0.08, -len / 2 + 0.3]), paint.metal, 0.07));   // rivets along its top
  return frontUp(g.add(deck));
}

PARTS.add({
  id: 'armour-wedge', family: 'tool', tab: 'chassis', mass: 0.6, power: 'none',
  paint: { main: 'citrine', metal: 'gunmetal', stripe: null },
  stripeZones: ['top'],
  size: [3.05, 2.5, 2.5],
  sockets: [],
  // part space = upright (x, z, -y); the plate and lip are smooth, so what they push slides up them
  collider: [
    { type: 'box', size: [2.4, 0.3, 0.5], pos: [0, 0.15, 0] },                                                  // beam
    { type: 'box', size: WEDGE_PLATE.size, pos: [0, WEDGE_MID[2], -WEDGE_MID[1]], rot: [WEDGE.slope - QUARTER, 0, 0], friction: 0.1 },
    { type: 'capsule', r: WEDGE.lipR, h: WEDGE_PLATE.size[0], pos: [0, WEDGE.lip[1], -WEDGE.lip[0]], rot: [0, 0, QUARTER], friction: 0.05 },
  ],
  /** The wedge's meshes (no moving pieces); its stripes run down the plate. */
  build(look) {
    const g = bakePiece('armour-wedge', wedgeShapes, look);
    if (look.stripe) g.add(frontUp(at(stripes(look.pattern, look.stripe, WEDGE_PLATE), ...WEDGE_MID, WEDGE.slope, 0, 0)));
    return g;
  },
});

/*
 * Kastari (a throwing arm), a lab catapult – a toy, never a cannon: a candy housing with a glowing seam carries two
 * metal cheeks; between them a fat coiled spring drum turns a candy arm with a round metal cup on its end. At rest the
 * arm lies back with the cup low behind the housing on a rubber cradle; the throw button lets the spring go – the arm
 * whips up and over, lets the ball go as it points half way up (an eighth of a turn: the throw that flies furthest) and
 * swings on to a soft stop, then winds back to rest (src/sim/throw.js). It throws along its own front (+Z): on a robot's
 * top that is ahead; turned, on a side, on the head – wherever it points (weird is allowed). Its arm is a joint of its
 * own kind ('fling'): the arm buttons never move it. Cable glands on both sides. Paint: main = housing, arm and the
 * cup's rim; metal = cheeks, axle, spring drum, cup, cradle posts and bolts; stripe = along the housing's top.
 */
const FLING = { pivot: /** @type {Vec3} */ ([0, 1.0, 0.6]), rest: -0.25, length: 1.9 };   // the arm's pivot; its angle at rest (below level, back); pivot to cup
const HOUSING = { size: /** @type {Vec3} */ ([1.3, 0.5, 1.9]), bevel: 0.18, run: 'z', face: 'y', loop: false };   // (and its stripes' zone)
const HOUSING_AT = [0, 0.25, -0.05];
// the cup's bowl, a side profile ([radius, height] round its axis, the axis = the way the cup faces): from the middle of
// its underside out and up its outside, over the rounded rim and down the inside to the middle of its floor (that way
// round, both its sides face out of the cup's metal)
const BOWL = [[0, -0.06], [0.16, -0.05], [0.36, 0], [0.53, 0.16], [0.56, 0.33], [0.5, 0.38], [0.44, 0.34], [0.36, 0.2], [0.22, 0.09], [0, 0.06]];
const RIM = [[0.52, 0.27], [0.6, 0.31], [0.6, 0.39], [0.52, 0.42], [0.46, 0.38]];   // a fat candy roll round the cup's rim, the same way round
// where a ball sits in the cup: its middle, in the arm's own frame (the arm along −Z, the cup facing +Y)
const CUP_SEAT = /** @type {Vec3} */ ([0, 0.36, -FLING.length]);

/** The Kastari's fixed shapes: housing, glowing seam, cheeks with bosses, axle, the cradle, glands, bolts. */
function throwerBaseShapes(paint) {
  const g = new Group(), [px, py, pz] = FLING.pivot, ringGlow = glow(CYAN, 2);
  g.add(at(roundBox(...HOUSING.size, paint.main, HOUSING.bevel, 2), ...HOUSING_AT));                // housing
  g.add(at(box(0.9, 0.04, 0.06, ringGlow), 0, 0.51, -0.62));                                        // glowing seam over the cradle
  for (const s of [1, -1]) {
    g.add(at(roundBox(0.2, 0.9, 0.62, paint.metal, 0.08, 1), s * 0.56, 0.72, pz));                  // cheek
    g.add(at(cylinder(0.22, 0.1, paint.metal, 10), s * 0.69, py, pz, 0, 0, QUARTER));               // boss on its outside
    g.add(at(cylinder(0.17, 0.03, ringGlow, 10), s * 0.745, py, pz, 0, 0, QUARTER));                  // its glowing ring
    g.add(at(cylinder(0.1, 0.16, paint.metal, 8), s * 0.68, 0.25, 0.3, 0, 0, QUARTER));              // cable gland (power in)
    g.add(at(box(0.14, 0.42, 0.14, paint.metal), s * 0.3, 0.62, -1.05));                            // cradle post
  }
  g.add(at(cylinder(0.08, 1.3, metal('chrome'), 12), px, py, pz, 0, 0, QUARTER));                    // axle
  g.add(at(box(0.78, 0.14, 0.24, rubber()), 0, 0.86, -1.05));                                       // the cradle's rubber pad
  g.add(bolts([[0.42, 0.5, -0.4], [-0.42, 0.5, -0.4], [0.42, 0.5, 0.62], [-0.42, 0.5, 0.62]], paint.metal, 0.07));
  return g;
}

/**
 * The arm's shapes round its pivot, drawn along −Z with the cup facing +Y and then tipped back to its rest angle: the
 * spring drum with its coils and glowing ring, the candy arm with a metal spine, the cup (a metal bowl with a candy rim).
 */
function throwerArmShapes(paint) {
  const arm = new Group(), coil = metal('chrome');
  arm.add(at(cylinder(0.3, 0.82, paint.metal, 12), 0, 0, 0, 0, 0, QUARTER));                       // spring drum
  for (const x of [-0.22, 0, 0.22]) arm.add(at(cylinder(0.33, 0.07, coil, 10), x, 0, 0, 0, 0, QUARTER));   // its coils
  arm.add(at(cylinder(0.312, 0.05, glow(CYAN, 2.5), 16), 0.36, 0, 0, 0, 0, QUARTER));              // glowing ring
  arm.add(at(roundBox(0.34, 0.28, 1.5, paint.main, 0.1, 1), 0, 0, -0.95));                          // the arm
  arm.add(at(box(0.12, 0.06, 1.2, paint.metal), 0, 0.16, -0.95));                                    // its spine
  arm.add(at(cylinder(0.2, 0.3, paint.metal, 12), 0, -0.02, -FLING.length + 0.42, QUARTER, 0, 0));   // the cup's neck
  arm.add(at(lathe(BOWL, paint.metal, 16), 0, -0.02, -FLING.length));                               // the cup
  arm.add(at(lathe(RIM, paint.main, 12), 0, -0.02, -FLING.length));                                 // its candy rim
  return at(new Group().add(arm), 0, 0, 0, FLING.rest, 0, 0);
}

/** A point of the arm's own frame (see throwerArmShapes) round the pivot as the arm lies at rest. @param {number[]} p */
const atRest = ([x, y, z]) => [x, y * Math.cos(FLING.rest) - z * Math.sin(FLING.rest), y * Math.sin(FLING.rest) + z * Math.cos(FLING.rest)];

const THROWER = {
  arm: {
    pos: FLING.pivot, axis: [1, 0, 0], joint: 'fling', mass: 0.25, limits: [0, 2.0],
    collider: [
      { type: 'box', size: [0.34, 0.3, 1.7], pos: atRest([0, 0, -0.85]), rot: [FLING.rest, 0, 0] },              // the arm
      { type: 'cylinder', r: 0.55, h: 0.45, pos: atRest([0, 0.15, -FLING.length]), rot: [FLING.rest, 0, 0] },   // the cup
    ],
  },
};
PARTS.add({
  id: 'thrower', family: 'tool', mass: 0.6, power: 'servo', level: 1, draw: 1,
  paint: { main: 'aquamarine', metal: 'brass', stripe: null },
  stripeZones: ['top'],
  size: [1.6, 1.35, 3.9],
  sockets: [],
  collider: [{ type: 'box', size: [1.3, 0.5, 1.9], pos: HOUSING_AT }, { type: 'box', size: [1.3, 0.9, 0.62], pos: [0, 0.72, FLING.pivot[2]] }],
  links: THROWER,
  throws: { link: 'arm', seat: atRest(CUP_SEAT).map((v, k) => v + FLING.pivot[k]) },
  // in a fight: the cup is what hits (a dry throw swings it over the robot's head), round the arm's pivot
  hitZone: { link: 'arm', pos: atRest(CUP_SEAT), r: 0.9 },
  port: [0.76, 0.25, 0.3], portDir: [1, 0, 0], twinPorts: [{ pos: [-0.76, 0.25, 0.3], dir: [-1, 0, 0] }],
  sparkPoint: [0, FLING.pivot[1], FLING.pivot[2]], smokePoint: [0, 0.55, -0.4],
  /** The Kastari's meshes; the arm goes in the child named 'arm'. */
  build(look) {
    const g = bakePiece('thrower', throwerBaseShapes, look);
    const arm = linkGroup('arm', THROWER.arm).add(bakePiece('thrower:arm', throwerArmShapes, look));
    if (look.stripe) g.add(at(stripes(look.pattern, look.stripe, HOUSING), ...HOUSING_AT));
    return g.add(arm);
  },
});

/*
 * Pennaarmur (a pen arm, chapter 4's reward): a fat toy marker on a little lifting arm, so a robot draws where it drives.
 * A candy shoulder on the socket holds a metal drum between two cheeks (the lift's servo, glowing rings on its ends);
 * from the drum a candy boom reaches forward to a metal clamp, and the marker stands in the clamp, nib down: a candy cap
 * with a glowing button, the barrel with a glowing ink window and a rubber grip, a metal cone and a glowing nib. The
 * button, the window and the nib glow in the ink's colour – the pen's own main paint (inkOf): a pink pen draws pink.
 * As built the boom is raised (PEN.rest): the pen is up. Its joint is a 'pen' (src/sim/pen.js lowers it until the nib
 * touches the floor, and lifts it again; the arm buttons never move it): lowered on a socket 1.25 high (the ready
 * 3-wheeler's front) the boom lies level and the pen stands straight; lower down it stops sooner, higher up it reaches
 * further – and from too high, turned the wrong way or upside down the nib never gets there (physics decides). Its
 * shapes are smooth (no friction): a pen on the floor glides. Drawn upright (frontUp turns it): on a front or back socket
 * it works as it is; on a side, turn it a quarter so the pen hangs down. Cable glands on top and out of both sides.
 * Paint: main = shoulder, boom, cap and barrel (and the ink); metal = flange, cheeks, drum, clamp, cone and glands;
 * stripe = along the boom.
 */
const PEN = {
  pivot: 0.62,        // the drum's middle, this far out from the socket (upright z)
  boom: 1.0,          // the clamp's middle, this far ahead of the drum
  tip: 1.25,          // the nib's tip, this far below the boom (with the boom level)
  rest: 0.44,         // as built the boom is raised this much (radians): the pen is up
  down: 1.05,         // it goes at most this far down from there (radians): the nib reaches 1.54 below the drum
};
const PEN_BOOM = { size: /** @type {Vec3} */ ([0.36, 0.3, 0.86]), bevel: 0.12, run: 'z', face: 'y', loop: false };   // (and its stripes' zone)
const PEN_BOOM_Z = 0.5;                 // the boom's middle, ahead of the drum
const SLIDE = 0;                        // the pen's shapes have no friction: it glides over the floor

/**
 * An upright point of the pen's moving piece (drawn with the boom level, round the drum) as the piece is built: tipped
 * up by PEN.rest. @param {number[]} p @returns {Vec3}
 */
const penRest = ([x, y, z]) => [x, y * Math.cos(PEN.rest) + z * Math.sin(PEN.rest), -y * Math.sin(PEN.rest) + z * Math.cos(PEN.rest)];

/**
 * A collider shape drawn upright – [x, y, z] in the upright drawing, tilted `tilt` radians about x – in the part's own
 * space: the quarter turn about x that frontUp gives the drawing (shapes stand along their own y).
 * @param {Collider} shape
 * @param {Vec3} pos
 * @param {number} [tilt]
 * @returns {Collider}
 */
const upright = (shape, [x, y, z], tilt = 0) => ({ ...shape, pos: [x, z, -y], rot: [tilt - QUARTER, 0, 0] });

/** The pen arm's fixed shapes, upright: flange, shoulder, the cheeks round the drum with their bosses, glands. */
function penBaseShapes(paint) {
  const g = new Group(), ringGlow = glow(CYAN, 2.5);
  g.add(at(roundCylinder(0.4, 0.16, paint.metal, 0.05, 12), 0, 0, 0.08, QUARTER, 0, 0));      // flange
  g.add(at(roundBox(0.78, 0.66, 0.42, paint.main, 0.16, 1), 0, 0, 0.36));                      // shoulder
  for (const s of [1, -1]) {
    g.add(at(roundBox(0.14, 0.56, 0.5, paint.metal, 0.06, 1), s * 0.33, 0, PEN.pivot));        // cheek
    g.add(at(cylinder(0.17, 0.08, paint.metal, 8), s * 0.44, 0, PEN.pivot, 0, 0, QUARTER));     // boss on its outside
    g.add(at(cylinder(0.13, 0.02, ringGlow, 8), s * 0.485, 0, PEN.pivot, 0, 0, QUARTER));       // its glowing ring
    g.add(at(cylinder(0.09, 0.1, paint.metal, 8), s * 0.43, 0.12, 0.3, 0, 0, QUARTER));          // cable gland out of the side
  }
  g.add(at(cylinder(0.09, 0.1, paint.metal, 8), 0, 0.37, 0.3));                                // cable gland on top (power in)
  return frontUp(g);
}

/**
 * The pen's own shapes round the drum, drawn with the boom level and then tipped up to its rest: the drum, the boom, the
 * clamp, the cap, the barrel and its grip, and the metal cone (what glows is penGlow's).
 */
function penArmShapes(paint) {
  const arm = new Group(), z = PEN.boom;
  arm.add(at(cylinder(0.2, 0.52, paint.metal, 12), 0, 0, 0, 0, 0, QUARTER));                     // drum
  arm.add(at(roundBox(...PEN_BOOM.size, paint.main, PEN_BOOM.bevel, 1), 0, 0, PEN_BOOM_Z));      // boom
  arm.add(at(roundCylinder(0.33, 0.34, paint.metal, 0.06, 12), 0, 0, z));                        // clamp
  arm.add(at(box(0.08, 0.2, 0.14, paint.metal), 0, 0, z + 0.36));                                // its screw block
  arm.add(at(roundCylinder(0.27, 0.28, paint.main, 0.08, 12), 0, 0.32, z));                       // cap
  arm.add(at(cylinder(0.24, 0.9, paint.main, 16), 0, -0.3, z));                                   // barrel
  arm.add(at(cylinder(0.255, 0.24, rubber(), 16), 0, -0.6, z));                                   // grip
  arm.add(at(lathe([[0.24, 0], [0.24, -0.06], [0.12, -0.26], [0.085, -0.32]], paint.metal, 14), 0, -0.75, z));   // cone
  return frontUp(at(new Group().add(arm), 0, 0, 0, -PEN.rest, 0, 0));
}

/** The pen's glowing bits in ink colour `hex`, placed like penArmShapes: the cap's button, the ink window, the nib. */
function penGlow(hex) {
  const g = new Group(), ink = glow(hex, 3), z = PEN.boom;
  g.add(at(cylinder(0.12, 0.05, ink, 12), 0, 0.48, z));                                         // button on the cap
  g.add(at(cylinder(0.245, 0.12, ink, 16), 0, -0.3, z));                                       // ink window round the barrel
  g.add(at(lathe([[0.086, 0], [0.075, -0.07], [0.04, -0.15], [0.014, -0.18], [0, -0.18]], ink, 12), 0, -1.07, z));   // nib
  return frontUp(at(new Group().add(g), 0, 0, 0, -PEN.rest, 0, 0));
}

const PEN_ARM = {
  pen: {
    pos: [0, PEN.pivot, 0], axis: [1, 0, 0], joint: 'pen', mass: 0.15, limits: [0, PEN.down],
    collider: [
      upright({ type: 'box', size: [0.52, 0.42, 0.42], friction: SLIDE }, [0, 0, 0], -PEN.rest),                                  // drum
      upright({ type: 'box', size: PEN_BOOM.size, friction: SLIDE }, penRest([0, 0, PEN_BOOM_Z]), -PEN.rest),                      // boom
      upright({ type: 'capsule', r: 0.26, h: 1.2, friction: SLIDE }, penRest([0, -0.39, PEN.boom]), -PEN.rest),                    // the pen
    ],
  },
};
const PEN_TIP = penRest([0, -PEN.tip, PEN.boom]);   // the nib's tip, round the drum, as built
PARTS.add({
  id: 'pen-arm', family: 'tool', mass: 0.3, power: 'servo', level: 1, draw: 0.5,
  paint: { main: 'rose-quartz', metal: 'steel', stripe: null },
  stripeZones: ['top'],
  size: [1.0, 2.15, 1.9],
  sockets: [],
  collider: [
    upright({ type: 'box', size: [0.8, 0.68, 0.46] }, [0, 0, 0.23]),                     // flange and shoulder
    upright({ type: 'box', size: [0.8, 0.56, 0.5] }, [0, 0, PEN.pivot]),                 // cheeks
  ],
  links: PEN_ARM,
  pen: { link: 'pen', tip: [PEN_TIP[0], PEN.pivot + PEN_TIP[2], -PEN_TIP[1]] },
  // the boom and the pen, all the way it swings
  keepClear: [upright({ type: 'box', size: [0.6, 1.9, 1.4] }, [0, -0.6, PEN.pivot + 0.75])],
  port: [0, 0.3, -0.42], portDir: [0, 0, -1], twinPorts: [{ pos: [0.48, 0.3, -0.12], dir: [1, 0, 0] }, { pos: [-0.48, 0.3, -0.12], dir: [-1, 0, 0] }],
  sparkPoint: [0, PEN.pivot, 0], smokePoint: [0, 0.36, -0.3],
  /** The pen arm's meshes; the pen goes in the child named 'pen', its glowing bits in the colour of its ink. */
  build(look) {
    const g = bakePiece('pen-arm', penBaseShapes, look);
    const pen = linkGroup('pen', PEN_ARM.pen).add(bakePiece('pen-arm:pen', penArmShapes, look), penGlow(inkOf(look.keys.main)));
    if (look.stripe) pen.add(frontUp(at(new Group().add(at(stripes(look.pattern, look.stripe, PEN_BOOM), 0, 0, PEN_BOOM_Z)), 0, 0, 0, -PEN.rest, 0, 0)));
    return g.add(pen);
  },
});
