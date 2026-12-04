// @ts-check
/* ---------------------------------------------------------------
   Brain family (Heili, and Ofurheili from the 20 Dec crate): one per
   robot. It numbers the parts, has a built-in tilt sensor and runs the
   programs. It talks to the other parts wirelessly, so it needs no
   power wire. `ports` = how many parts it can give orders to (a side
   of wheels is one, lights none: src/parts/drive.js). Both brains have
   the same sockets, so one dropped on the other takes its place with
   everything on it (swapPart in src/workshop/edit.js).
   --------------------------------------------------------------- */
import { Group } from 'three/webgpu';
import { at, box, roundBox, cylinder, roundCylinder, capsule, ball, rod, tyre, ring, lathe, bolts } from '../gfx/shapes.js';
import { bakePiece } from '../gfx/merge.js';
import { stripes } from '../gfx/stripes.js';
import { glow, glass } from '../gfx/paint.js';
import { PARTS } from './registry.js';

const QUARTER = Math.PI / 2;
const CYAN = 0x3fd8ff;                     // the mech seams always glow the HUD's cyan (his chosen light colour is look.glow)

/*
 * Heili, a mech helmet: a chunky head on a metal turret ring with a glowing core ring under it; an armoured brow
 * over a glossy black visor in a metal frame, with two glowing eyes; jaw guards on the cheeks; a glowing vent behind metal slats for
 * a mouth; ear hubs with glowing rings (the side sockets: a servo on an ear makes a shoulder); cooling fins on the
 * back and an antenna with a glowing tip. Paint: main = head, brow and jaw guards; metal = turret ring, face frame,
 * ears, vent, fins, antenna and bolts; stripe = over the head from the chin to the back;
 * glow = the eyes, the core ring and the antenna tip (look.glow: cyan unless he chose a colour; the seams stay cyan).
 */
const HEAD = { size: [2.6, 2.1, 2.3], bevel: 0.38, run: 'z', face: 'y' };

/** The head's fixed shapes (all but the eyes, the core ring and the antenna tip, which a place may light up). */
function headShapes(paint) {
  const g = new Group(), seam = glow(CYAN, 2);
  g.add(at(roundCylinder(0.95, 0.26, paint.metal, 0.08, 20), 0, 0.13, 0));              // turret ring
  g.add(at(roundBox(...HEAD.size, paint.main, HEAD.bevel, 2), 0, 1.4, 0));               // head
  g.add(at(roundBox(2.4, 1.13, 0.22, paint.metal, 0.08, 1), 0, 1.6, 1.06));            // face frame
  g.add(at(roundBox(2.2, 0.95, 0.3, glass(), 0.12, 1), 0, 1.6, 1.07));                  // visor
  g.add(at(roundBox(2.5, 0.28, 0.6, paint.main, 0.1, 1), 0, 2.18, 1.0, 0.3, 0, 0));      // brow
  // the mouth: a glowing vent behind four metal slats, in a metal frame
  g.add(at(roundBox(1.3, 0.46, 0.12, paint.metal, 0.05, 1), 0, 0.88, 1.13));
  g.add(at(box(1.0, 0.24, 0.06, seam), 0, 0.88, 1.2));
  for (const x of [-0.375, -0.125, 0.125, 0.375]) g.add(at(box(0.08, 0.32, 0.08, paint.metal), x, 0.88, 1.2));
  for (const s of [1, -1]) {
    g.add(at(roundBox(0.3, 0.85, 0.7, paint.main, 0.1, 1), s * 1.25, 0.82, 0.88, 0, -s * 0.25, 0));  // jaw guard
    g.add(at(roundCylinder(0.52, 0.24, paint.metal, 0.08, 16), s * 1.42, 1.45, 0, 0, 0, QUARTER)); // ear hub
    g.add(at(tyre(0.42, 0.07, seam, 16), s * 1.56, 1.45, 0, 0, 0, QUARTER));                    // its light ring
  }
  for (const y of [1.85, 2.02, 2.19]) g.add(at(box(1.4, 0.08, 0.12, paint.metal), 0, y, -1.18));   // cooling fins
  // the antenna: a metal foot, a thick mast with a light ring, a thin mast on top
  g.add(at(roundBox(0.4, 0.16, 0.4, paint.metal, 0.05, 1), 0.72, 2.5, -0.55));
  g.add(rod([0.72, 2.5, -0.55], [0.8, 2.95, -0.55], 0.08, paint.metal, 10));
  g.add(at(cylinder(0.11, 0.06, seam, 12), 0.8, 2.95, -0.55));
  g.add(rod([0.8, 2.95, -0.55], [0.9, 3.35, -0.55], 0.045, paint.metal, 8));
  g.add(bolts([[1.36, 0.6, 0.95, 'x'], [-1.36, 0.6, 0.95, 'x'], [0.7, 0.88, 1.2, 'z'], [-0.7, 0.88, 1.2, 'z']], paint.metal, 0.1));
  return g;
}

/**
 * The two eyes in the robot's light colour, round their middle (a place blinks them by squashing their group): r = how
 * thick, long = how long each is, x = how far each sits from the middle, sides = how round.
 */
function eyeShapes(hex, r = 0.15, long = 0.34, x = 0.47, sides = 10) {
  const g = new Group(), eye = glow(hex, 8);
  for (const s of [-1, 1]) g.add(at(capsule(r, long, eye, sides), s * x, 0, 0, 0, 0, QUARTER));
  return g;
}

PARTS.add({
  id: 'brain', family: 'brain', mass: 0.8, power: 'none', ports: 8,
  paint: { main: 'emerald', metal: 'steel', stripe: null },
  stripeZones: ['top'],
  size: [3.1, 3.6, 2.7],
  sockets: [
    { id: 'top', pos: [0, 2.45, 0], normal: [0, 1, 0], size: 'l' },
    { id: 'front', pos: [0, 0.88, 1.23], normal: [0, 0, 1], size: 's' },
    { id: 'back', pos: [0, 1.4, -1.15], normal: [0, 0, -1], size: 'm' },
    { id: 'left', pos: [1.54, 1.45, 0], normal: [1, 0, 0], size: 'm' },
    { id: 'right', pos: [-1.54, 1.45, 0], normal: [-1, 0, 0], size: 'm' },
  ],
  collider: [
    { type: 'cylinder', r: 0.95, h: 0.35, pos: [0, 0.175, 0] },
    { type: 'box', size: [2.6, 2.1, 2.3], pos: [0, 1.4, 0] },
    { type: 'capsule', r: 0.15, h: 0.85, pos: [0.8, 2.95, -0.55] },           // antenna
  ],
  keepClear: [{ type: 'box', size: [2.8, 1.8, 3.0], pos: [0, 1.5, 2.5] }],   // the face – eyes, visor, mouth – and the space in front of it
  /** The brain's meshes (no moving pieces). */
  build(look) {
    const g = bakePiece('brain', headShapes, look), core = glow(look.glow, 3);
    const ring = at(cylinder(1.0, 0.1, core, 24), 0, 0.3, 0);                       // glowing core ring
    ring.name = 'coreRing';                                                         // a place may change the colour of the lights
    const eyes = at(eyeShapes(look.glow), 0, 1.62, 1.2);
    eyes.name = 'eyes';                                                             // a place may blink them
    const tip = at(ball(0.17, core, 12), 0.91, 3.42, -0.55);
    tip.name = 'antennaTip';                                                        // a place may make it pulse
    g.add(ring, eyes, tip);
    if (look.stripe) g.add(at(stripes(look.pattern, look.stripe, HEAD), 0, 1.4, 0));
    return g;
  },
});

/*
 * Ofurheili, the big brain (a gift part: the 20 Dec crate, D-103): the same mech-helmet family as Heili, bigger and
 * grander, with 12 ports. A wider, taller head on a broad turret ring with twelve glowing port lights round it (one
 * per port) and the glowing core ring above them; a crown on top: a metal collar holding a cluster of glowing
 * crystals under two crossed metal hoops with a cap where they meet (the top socket); the armoured brow, visor, eyes
 * and mouth vent of Heili, all a size up; heavy cheek armour; big ear hubs with glowing rings (the side sockets, at
 * the same places as Heili's give or take a little, so a swap keeps everything on it); three thick cooling fins on the
 * back; twin antennas with glowing tips. Paint: main = head, brow, cheek armour and the crown's collar band; metal =
 * turret ring, face frame, ears, vent, fins, hoops, cap, antennas and bolts; stripe = over the head from the chin to
 * the back; glow = the eyes, the core ring, the crystals and the antenna tips (look.glow); the port lights and seams
 * stay the HUD's cyan (cyan is a power port's colour in Víra).
 */
const BIG = { size: [2.9, 2.2, 2.5], bevel: 0.42, run: 'z', face: 'y' };
const BIG_Y = 1.52;                          // the middle of Ofurheili's head
const CROWN_Y = 2.84;                        // the top of the crown's collar: the crystals stand on it, the hoops turn round it
const HOOP = 0.72;                           // the radius of the crown's hoops
const ANTENNAS = [[0.98, -0.72], [-0.98, -0.72]];   // where the twin antennas stand on the head (x, z)

/** Ofurheili's fixed shapes (all but the eyes, the core ring, the crystals and the antenna tips, which a place may light up). */
function bigHeadShapes(paint) {
  const g = new Group(), seam = glow(CYAN, 2);
  g.add(at(roundCylinder(1.08, 0.36, paint.metal, 0.1, 12), 0, 0.18, 0));               // turret ring
  for (let i = 0; i < 12; i++) {                                                         // its twelve port lights
    const a = (i + 0.5) * (Math.PI / 6);
    g.add(at(box(0.14, 0.14, 0.06, seam), Math.sin(a) * 1.08, 0.18, Math.cos(a) * 1.08, 0, a, 0));
  }
  g.add(at(roundBox(...BIG.size, paint.main, BIG.bevel, 2), 0, BIG_Y, 0));               // head
  g.add(at(roundBox(2.66, 1.2, 0.22, paint.metal, 0.09, 1), 0, 1.72, 1.17));             // face frame
  g.add(at(roundBox(2.44, 1.0, 0.3, glass(), 0.13, 1), 0, 1.72, 1.18));                  // visor
  g.add(at(roundBox(2.8, 0.34, 0.66, paint.main, 0.12, 1), 0, 2.34, 1.08, 0.3, 0, 0));   // brow
  // the mouth: a glowing vent behind four metal slats, in a metal frame
  g.add(at(roundBox(1.5, 0.5, 0.12, paint.metal, 0.05, 1), 0, 0.93, 1.25));
  g.add(at(box(1.2, 0.26, 0.06, seam), 0, 0.93, 1.32));
  for (const x of [-0.42, -0.14, 0.14, 0.42]) g.add(at(box(0.09, 0.34, 0.08, paint.metal), x, 0.93, 1.32));
  for (const s of [1, -1]) {
    g.add(at(roundBox(0.4, 1.05, 0.9, paint.main, 0.13, 1), s * 1.36, 0.92, 0.86, 0, -s * 0.25, 0));  // cheek armour
    g.add(at(roundCylinder(0.6, 0.26, paint.metal, 0.08, 12), s * 1.51, 1.55, 0, 0, 0, QUARTER));      // ear hub
    g.add(at(tyre(0.48, 0.08, seam, 10), s * 1.64, 1.55, 0, 0, 0, QUARTER));                           // its light ring
  }
  for (const y of [1.98, 2.2, 2.42]) g.add(at(box(1.9, 0.12, 0.26, paint.metal), 0, y, -1.3));   // cooling fins
  // the crown: a collar in the coat, two crossed metal hoops over the crystals, a cap where they meet
  g.add(at(roundCylinder(0.82, 0.22, paint.main, 0.08, 10), 0, CROWN_Y - 0.11, 0));
  for (const across of [0, QUARTER]) g.add(at(ring(HOOP, 0.075, paint.metal, 10, Math.PI), 0, CROWN_Y, 0, -QUARTER, 0, across));   // left to right, front to back
  g.add(at(roundCylinder(0.26, 0.16, paint.metal, 0.06, 10), 0, CROWN_Y + HOOP + 0.04, 0));
  // the twin antennas: a metal foot, a thick mast with a light ring, a thin mast on top
  for (const [x, z] of ANTENNAS) {
    const out = Math.sign(x) * 0.12;
    g.add(at(cylinder(0.2, 0.16, paint.metal, 8), x, 2.62, z));
    g.add(rod([x, 2.6, z], [x + out * 0.6, 3.05, z], 0.08, paint.metal, 8));
    g.add(at(cylinder(0.11, 0.06, seam, 8), x + out * 0.6, 3.05, z));
    g.add(rod([x + out * 0.6, 3.05, z], [x + out, 3.45, z], 0.045, paint.metal, 6));
  }
  g.add(bolts([[1.55, 0.6, 0.95, 'x'], [-1.55, 0.6, 0.95, 'x'], [0.85, 0.93, 1.3, 'z'], [-0.85, 0.93, 1.3, 'z']], paint.metal, 0.1));
  return g;
}

/**
 * The crown's crystals in paint.main (the glow they are baked with): a tall one in the middle and four leaning round
 * it, six-sided and pointed at both ends.
 */
function crystalShapes(paint) {
  const g = new Group();
  /** One crystal, r wide and h tall, standing on its point. */
  const crystal = (r, h) => lathe([[0, 0], [r, h * 0.22], [r, h * 0.72], [0, h]], paint.main, 6);
  g.add(at(crystal(0.24, 0.78), 0, -0.04, 0));
  for (let i = 0; i < 4; i++) {
    const a = (i + 0.5) * QUARTER;
    g.add(at(crystal(0.14, 0.46), Math.sin(a) * 0.3, -0.02, Math.cos(a) * 0.3, Math.cos(a) * 0.4, 0, -Math.sin(a) * 0.4));
  }
  return g;
}

PARTS.add({
  id: 'brain-super', family: 'brain', mass: 1.1, power: 'none', ports: 12,
  paint: { main: 'amethyst', metal: 'steel', stripe: null },
  stripeZones: ['top'],
  size: [3.4, 3.9, 3.0],
  sockets: [
    { id: 'top', pos: [0, CROWN_Y + HOOP + 0.12, 0], normal: [0, 1, 0], size: 'l' },
    { id: 'front', pos: [0, 0.93, 1.35], normal: [0, 0, 1], size: 's' },
    { id: 'back', pos: [0, 1.45, -1.25], normal: [0, 0, -1], size: 'm' },
    { id: 'left', pos: [1.64, 1.55, 0], normal: [1, 0, 0], size: 'm' },
    { id: 'right', pos: [-1.64, 1.55, 0], normal: [-1, 0, 0], size: 'm' },
  ],
  collider: [
    { type: 'cylinder', r: 1.08, h: 0.42, pos: [0, 0.21, 0] },
    { type: 'box', size: [2.9, 2.2, 2.5], pos: [0, BIG_Y, 0] },
    { type: 'cylinder', r: 0.8, h: 1.12, pos: [0, 3.18, 0] },                // crown
    { type: 'capsule', r: 0.15, h: 0.85, pos: [1.04, 3.05, -0.72] },         // antennas
    { type: 'capsule', r: 0.15, h: 0.85, pos: [-1.04, 3.05, -0.72] },
  ],
  keepClear: [
    { type: 'box', size: [3.0, 1.9, 3.0], pos: [0, 1.6, 2.7] },              // the face – eyes, visor, mouth – and the space in front of it
    { type: 'cylinder', r: 0.9, h: 1.0, pos: [0, 3.3, 0] },                  // the crown's crystals
  ],
  /** Ofurheili's meshes (no moving pieces). */
  build(look) {
    const g = bakePiece('brain-super', bigHeadShapes, look), core = glow(look.glow, 3);
    const band = at(cylinder(1.1, 0.1, core, 24), 0, 0.4, 0);                         // glowing core ring
    const crystals = at(bakePiece('brain-super:crystals', crystalShapes, { main: glow(look.glow, 1.5) }), 0, CROWN_Y, 0);   // the crown's crystals
    band.name = crystals.name = 'coreRing';                                         // a place may change the colour of the lights
    const eyes = at(eyeShapes(look.glow, 0.17, 0.4, 0.52, 8), 0, 1.74, 1.31);
    eyes.name = 'eyes';                                                             // a place may blink them
    g.add(band, crystals, eyes);
    for (const [x, z] of ANTENNAS) {
      const tip = at(ball(0.17, core, 8), x + Math.sign(x) * 0.13, 3.52, z);
      tip.name = 'antennaTip';                                                      // a place may make it pulse
      g.add(tip);
    }
    if (look.stripe) g.add(at(stripes(look.pattern, look.stripe, BIG), 0, BIG_Y, 0));
    return g;
  },
});
