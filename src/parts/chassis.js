/* ---------------------------------------------------------------
   Chassis family (Undirvagn): ready-made bases with their wheels and
   motors already in place.
   --------------------------------------------------------------- */
import { Group } from 'three/webgpu';
import { at, box, roundBox, roundCylinder, cylinder, ball, tyre, piston, bolts } from '../gfx/shapes.js';
import { bakePiece } from '../gfx/merge.js';
import { stripes } from '../gfx/stripes.js';
import { rubber, glow, metal } from '../gfx/paint.js';
import { PARTS, linkGroup } from './registry.js';
import { wheelShapes } from './wheel-look.js';

const QUARTER = Math.PI / 2;
const CYAN = 0x3fd8ff;                     // power glows cyan (the HUD's cyan)

/** A driven wheel link at pos: a fat tyre (radius 1) spinning about X, with its motor inside the chassis. */
const wheel = pos => ({
  pos, axis: [1, 0, 0], joint: 'motor', mass: 0.5,
  collider: [{ type: 'cylinder', r: 1, h: 0.85, rot: [0, 0, QUARTER] }],
});

/** A ready car's wheel round its axle (along X), its outside facing out: side = 1 on the left (+X), -1 on the right. */
const sideWheel = (paint, side, detail) => at(wheelShapes(paint, detail), 0, 0, 0, 0, 0, -side * QUARTER);

/**
 * An armoured mudguard over a wheel: three chamfered plates round it like half a hexagon nut, with a cyan light
 * line along the outside of each. (x, y, z) = the wheel's axle; side = 1 on the left.
 */
function fender(g, paint, x, y, z, side) {
  const R = 1.16, length = 2 * R * Math.tan(Math.PI * 25 / 180), line = glow(CYAN, 2);
  for (const deg of [40, 90, 140]) {
    const a = (deg * Math.PI) / 180, py = y + Math.sin(a) * R, pz = z + Math.cos(a) * R;
    g.add(at(roundBox(0.95, 0.16, length, paint.main, 0.06, 1), x, py, pz, QUARTER - a, 0, 0));
    g.add(at(box(0.03, 0.05, length - 0.1, line), x + side * 0.48, py, pz, QUARTER - a, 0, 0));
  }
}

/*
 * The ready 3-wheeler (Þriggja hjóla bíll), a little armoured mech-car: a metal body on a metal frame, under a
 * candy armour plate with a cyan light seam round its foot; two armour pods on the front corners carry the slit
 * headlights and side air intakes; armoured mudguards with light lines, held by piston struts, cover the two
 * driven wheels at the back; a glowing air intake sits in the bumper and two thrusters at the back; a metal ball
 * caster in front slides (low friction) so the car turns on the spot.
 * Origin = the floor under it. Paint: main = top plate, pods, mudguards and wheel rims; metal = body, frame,
 * bumper, hubs, slats, struts, thrusters, caster and bolts; stripe = over the top plate from front to back.
 */
const TOP = { size: [3.1, 0.18, 3.5], bevel: 0.08, run: 'z', face: 'y' };
const CAR3 = {
  wheelL: wheel([2.15, 1, -0.7]),
  wheelR: wheel([-2.15, 1, -0.7]),
};

/** The car's fixed shapes (everything but the wheels). */
function carBody(paint) {
  const g = new Group(), seam = glow(CYAN, 2), dark = rubber();
  g.add(at(box(3.0, 0.42, 3.7, paint.metal), 0, 0.82, 0));                               // frame
  g.add(at(roundBox(3.4, 0.45, 3.9, paint.metal, 0.12, 1), 0, 1.13, 0));                 // body
  g.add(at(box(3.2, 0.03, 3.6, seam), 0, 1.36, 0));                                     // light seam
  g.add(at(roundBox(...TOP.size, paint.main, TOP.bevel, 2), 0, 1.41, 0));                // top armour plate
  // front: bumper with a glowing air intake behind four slats
  g.add(at(roundBox(2.6, 0.38, 0.32, paint.metal, 0.1, 1), 0, 0.8, 1.84));
  g.add(at(box(1.5, 0.16, 0.04, seam), 0, 0.8, 2.0));
  for (const x of [-0.54, -0.18, 0.18, 0.54]) g.add(at(box(0.07, 0.22, 0.06, paint.metal), x, 0.8, 2.02));
  for (const s of [1, -1]) {
    fender(g, paint, s * 2.15, 1, -0.7, s);
    // an armour pod on the front corner: a slit headlight in front, an air intake (glow behind slats) on the side
    g.add(at(roundBox(0.5, 0.6, 1.43, paint.main, 0.12, 1), s * 1.47, 1.3, 1.265));
    g.add(piston([s * 1.6, 1.2, 0.62], [s * 1.95, 1.72, 0.12], 0.07, paint.metal, metal('chrome')));   // mudguard strut
    g.add(at(box(0.34, 0.11, 0.05, glow(0xeaf8ff, 6)), s * 1.47, 1.42, 1.985));
    g.add(at(box(0.04, 0.22, 0.5, seam), s * 1.72, 1.3, 1.5));
    for (const z of [1.32, 1.5, 1.68]) g.add(at(box(0.06, 0.28, 0.07, paint.metal), s * 1.73, 1.3, z));
    // a thruster at the back: a metal nozzle with a glowing core
    g.add(at(cylinder(0.24, 0.16, paint.metal, 12), s * 1.2, 1.15, -1.96, QUARTER, 0, 0));
    g.add(at(cylinder(0.15, 0.02, seam, 12), s * 1.2, 1.15, -2.04, QUARTER, 0, 0));
    g.add(at(box(0.5, 0.14, 0.12, dark), s * 0.6, 0.82, -1.86));                        // rear vents
  }
  g.add(at(cylinder(0.36, 0.3, paint.metal, 12), 0, 0.72, 1.35));                       // caster housing and ball
  g.add(at(ball(0.42, paint.metal, 10), 0, 0.42, 1.35));
  g.add(bolts([[1.3, 1.5, -1.6], [-1.3, 1.5, -1.6], [1.1, 0.8, 2.0, 'z'], [-1.1, 0.8, 2.0, 'z']], paint.metal, 0.12));
  return g;
}

PARTS.add({
  id: 'chassis-car3', family: 'chassis', mass: 3, power: 'motor', level: 1, draw: 2,
  paint: { main: 'emerald', metal: 'gunmetal', stripe: null },
  stripeZones: ['top'],
  size: [5.2, 2.3, 4],
  sockets: [
    { id: 'top', pos: [0, 1.5, 0], normal: [0, 1, 0], size: 'l' },
    { id: 'front', pos: [0, 1.25, 1.95], normal: [0, 0, 1], size: 'm' },
    { id: 'back', pos: [0, 1.25, -1.95], normal: [0, 0, -1], size: 'm' },
    { id: 'left', pos: [1.7, 1.25, 1], normal: [1, 0, 0], size: 'm' },
    { id: 'right', pos: [-1.7, 1.25, 1], normal: [-1, 0, 0], size: 'm' },
    { id: 'top-front-left', pos: [1.1, 1.5, 1.45], normal: [0, 1, 0], size: 's' },
    { id: 'top-front-right', pos: [-1.1, 1.5, 1.45], normal: [0, 1, 0], size: 's' },
    { id: 'top-back-left', pos: [1.1, 1.5, -1.45], normal: [0, 1, 0], size: 's' },
    { id: 'top-back-right', pos: [-1.1, 1.5, -1.45], normal: [0, 1, 0], size: 's' },
  ],
  collider: [
    { type: 'box', size: [3.4, 0.9, 3.9], pos: [0, 1.05, 0] },
    { type: 'ball', r: 0.42, pos: [0, 0.42, 1.35], friction: 0.05 },          // the caster slides
  ],
  links: CAR3,
  port: [-0.55, 1.5, -1.65], portDir: [0, 1, 0],
  sparkPoint: [0, 1.6, -1.2], smokePoint: [0, 1.7, -1.6],
  /** The car's meshes; each wheel goes in a child named like its link. */
  build(look) {
    const g = bakePiece('chassis-car3', carBody, look);
    if (look.stripe) g.add(at(stripes(look.pattern, look.stripe, TOP), 0, 1.41, 0));
    for (const [name, side] of [['wheelL', 1], ['wheelR', -1]]) {
      g.add(linkGroup(name, CAR3[name]).add(bakePiece(`chassis-car3:${name}`, paint => sideWheel(paint, side), look)));
    }
    return g;
  },
});

/*
 * The ready 4-wheeler (Fjórhjóla bíll), a heavy armoured rover that pushes hard: a metal body on a metal frame
 * under a candy deck plate with a cyan light seam round its foot; along each side a long candy armour guard arches
 * over both wheels (sloping down in front and behind) on a metal wall, with light lines; a heavy metal push bar with
 * two upright rams, slit headlights and a glowing air intake at the front, two thrusters at the back. Four driven wheels (skid
 * steering: it turns by driving one side back, its tyres scrubbing round – stable, but turning takes more power).
 * Origin = the floor under it. Sockets are named like the 3-wheeler's (left and right are on the armour guards).
 * Paint: main = deck plate, armour guards and wheel rims; metal = body, frame, walls, push bar, thrusters, hubs
 * and bolts; stripe = over the deck plate from front to back.
 */
const DECK4 = { size: [3.1, 0.18, 4.3], bevel: 0.08, run: 'z', face: 'y' };
const CAR4 = {
  wheelFL: wheel([2.15, 1, 1.4]), wheelFR: wheel([-2.15, 1, 1.4]),
  wheelBL: wheel([2.15, 1, -1.4]), wheelBR: wheel([-2.15, 1, -1.4]),
};
// the ready cars' wheels look the same; the 4-wheeler's are a little simpler (it has twice as many)
const WHEEL4 = { sides: 12, treads: 8 };

/** The 4-wheeler's fixed shapes (everything but the wheels). */
function car4Body(paint) {
  const g = new Group(), seam = glow(CYAN, 2);
  g.add(at(box(3.0, 0.42, 4.5, paint.metal), 0, 0.82, 0));                               // frame
  g.add(at(roundBox(3.4, 0.45, 4.8, paint.metal, 0.12, 1), 0, 1.13, 0));                 // body
  g.add(at(box(3.2, 0.03, 4.6, seam), 0, 1.36, 0));                                     // light seam
  g.add(at(roundBox(...DECK4.size, paint.main, DECK4.bevel, 2), 0, 1.41, 0));            // deck plate
  // front: the push bar, two rams with slit headlights, a glowing air intake behind slats on each side of the middle
  g.add(at(roundBox(3.7, 0.5, 0.42, paint.metal, 0.12, 1), 0, 0.98, 2.6));
  for (const s of [1, -1]) {
    g.add(at(box(0.34, 0.95, 0.4, paint.metal), s * 1.25, 1.2, 2.62));                  // ram
    g.add(at(box(0.26, 0.1, 0.04, glow(0xeaf8ff, 6)), s * 1.25, 1.52, 2.83));            // headlight
    g.add(at(box(0.7, 0.16, 0.04, seam), s * 0.62, 0.98, 2.82));                        // air intake
    for (const x of [0.42, 0.62, 0.82]) g.add(at(box(0.06, 0.24, 0.06, paint.metal), s * x, 0.98, 2.83));
  }
  for (const s of [1, -1]) {
    // the armour guard over both wheels: a long top plate and a sloping plate down in front and behind (like the
    // 3-wheeler's mudguards), each with a light line along its outside, on a metal wall beside the deck
    g.add(at(box(0.32, 0.72, 3.4, paint.metal), s * 1.62, 1.66, 0));                     // wall
    g.add(at(roundBox(1.0, 0.32, 3.9, paint.main, 0.1, 1), s * 2.15, 2.16, 0));          // top plate
    g.add(at(box(0.03, 0.05, 3.7, seam), s * 2.655, 2.04, 0));
    for (const f of [1, -1]) {
      const a = f > 0 ? 0.7 : Math.PI - 0.7, y = 1 + Math.sin(a) * 1.16, z = f * 1.4 + Math.cos(a) * 1.16;
      g.add(at(roundBox(1.0, 0.2, 1.1, paint.main, 0.08, 1), s * 2.15, y, z, QUARTER - a, 0, 0));
      g.add(at(box(0.03, 0.05, 1.0, seam), s * 2.655, y, z, QUARTER - a, 0, 0));
    }
    // a thruster at the back: a metal nozzle with a glowing core
    g.add(at(cylinder(0.24, 0.16, paint.metal, 10), s * 1.0, 1.15, -2.45, QUARTER, 0, 0));
    g.add(at(cylinder(0.15, 0.02, seam, 10), s * 1.0, 1.15, -2.53, QUARTER, 0, 0));
  }
  g.add(bolts([[2.15, 2.32, 1.5], [-2.15, 2.32, 1.5], [2.15, 2.32, -1.5], [-2.15, 2.32, -1.5]], paint.metal, 0.12));
  return g;
}

PARTS.add({
  id: 'chassis-car4', family: 'chassis', mass: 4, power: 'motor', level: 1, draw: 3,
  paint: { main: 'sapphire', metal: 'gunmetal', stripe: null },
  stripeZones: ['top'],
  size: [5.4, 2.4, 5.7],
  sockets: [
    { id: 'top', pos: [0, 1.5, 0], normal: [0, 1, 0], size: 'l' },
    { id: 'front', pos: [0, 0.98, 2.81], normal: [0, 0, 1], size: 'm' },
    { id: 'back', pos: [0, 1.13, -2.4], normal: [0, 0, -1], size: 'm' },
    { id: 'left', pos: [2.65, 2.16, 0], normal: [1, 0, 0], size: 'm' },
    { id: 'right', pos: [-2.65, 2.16, 0], normal: [-1, 0, 0], size: 'm' },
    { id: 'top-front-left', pos: [0.9, 1.5, 1.6], normal: [0, 1, 0], size: 's' },
    { id: 'top-front-right', pos: [-0.9, 1.5, 1.6], normal: [0, 1, 0], size: 's' },
    { id: 'top-back-left', pos: [0.9, 1.5, -1.6], normal: [0, 1, 0], size: 's' },
    { id: 'top-back-right', pos: [-0.9, 1.5, -1.6], normal: [0, 1, 0], size: 's' },
  ],
  collider: [
    { type: 'box', size: [3.4, 0.9, 4.8], pos: [0, 1.05, 0] },
    { type: 'box', size: [3.7, 0.5, 0.42], pos: [0, 0.98, 2.6] },                        // push bar
    { type: 'box', size: [1.0, 0.32, 3.9], pos: [2.15, 2.16, 0] },                      // armour guards
    { type: 'box', size: [1.0, 0.32, 3.9], pos: [-2.15, 2.16, 0] },
  ],
  links: CAR4,
  port: [-0.55, 1.5, -1.9], portDir: [0, 1, 0],
  sparkPoint: [0, 1.6, -1.2], smokePoint: [0, 1.7, -1.8],
  /** The car's meshes; each wheel goes in a child named like its link. */
  build(look) {
    const g = bakePiece('chassis-car4', car4Body, look);
    if (look.stripe) g.add(at(stripes(look.pattern, look.stripe, DECK4), 0, 1.41, 0));
    for (const name of Object.keys(CAR4)) {
      const side = CAR4[name].pos[0] > 0 ? 1 : -1;
      g.add(linkGroup(name, CAR4[name]).add(bakePiece(`chassis-car4:${side}`, paint => sideWheel(paint, side, WHEEL4), look)));
    }
    return g;
  },
});

/*
 * The drawing cart (Teiknivagn, chapter 4's – Endurtekning): a ready 2-wheeler built round a pen well – a hole through
 * its middle, right between its two driven wheels, where it turns on the spot. The socket on the well's back wall
 * ('pen', facing forward, as high as the 3-wheeler's front) holds a Pennaarmur so that its nib comes down exactly
 * between the wheels: whatever the cart drives and turns, the pen draws the path itself, so a square program draws a
 * square (on a car's front the pen swings round every turn and draws round "ears": D-145). Its body is a U of metal
 * frame under candy armour round the well – a block behind it, a bridge in front, a pod on each side – with a gold
 * light round the well's mouth, armoured mudguards over the wheels, slit headlights and a glowing air intake in
 * front, two thrusters at the back, a ball caster under the block and one under the bridge. The front one rides a
 * little over the floor (a skid that catches the cart if it pitches forward): on four feet all on the floor the wheels
 * carried too little of its weight to grip, and it hardly moved. Origin = the floor under the middle of its wheels.
 * Paint: main = the armour, mudguards and wheel rims; metal = frame, bumper, hubs, struts, thrusters, casters and bolts;
 * stripe = along both side pods, front to back.
 */
const WELL = { x: 0.65, back: -1.62, front: 0.75 };   // the pen well: its half width, its back wall (the pen socket) and front edge
const BLOCK = [-2.3, WELL.back], BRIDGE = [WELL.front, 2.05];   // the block behind the well, the bridge in front of it (z from, to)
const POD = { size: [1.05, 0.18, WELL.front - WELL.back], bevel: 0.08, run: 'z', face: 'y' };   // a side pod's armour plate (and its stripes' zone)
const POD_X = WELL.x + POD.size[0] / 2, POD_Z = (WELL.back + WELL.front) / 2;
const CART = {
  wheelL: wheel([2.15, 1, 0]),
  wheelR: wheel([-2.15, 1, 0]),
};
const CASTERS = [[0.52, 1.5], [0.42, -1.95]];        // the ball casters' middles [y, z]: the front one 0.1 over the floor
const CASTER_R = 0.42;
/** The length and the middle along z of a stretch [from, to] across the whole cart. */
const across = ([from, to]) => ({ d: to - from, z: (from + to) / 2 });

/** The drawing cart's fixed shapes (everything but the wheels). */
function cartBody(paint) {
  const g = new Group(), seam = glow(CYAN, 2), gold = glow(0xffc247, 3), dark = rubber();
  for (const { d, z } of [across(BLOCK), across(BRIDGE)]) {    // the block and the bridge: frame, body, seam, armour
    g.add(at(box(3.0, 0.42, d - 0.1, paint.metal), 0, 0.82, z));
    g.add(at(box(3.4, 0.45, d, paint.metal), 0, 1.13, z));
    g.add(at(box(3.2, 0.03, d - 0.1, seam), 0, 1.36, z));
    g.add(at(roundBox(3.1, 0.18, d - 0.2, paint.main, 0.08, 1), 0, 1.41, z));
  }
  for (const s of [1, -1]) {
    // a side pod between them: frame, body, seam and its armour plate, and the well's gold rim along its inside
    g.add(at(box(0.85, 0.42, POD.size[2], paint.metal), s * POD_X, 0.82, POD_Z));
    g.add(at(box(1.05, 0.45, POD.size[2] + 0.1, paint.metal), s * POD_X, 1.13, POD_Z));
    g.add(at(box(0.03, 0.03, POD.size[2], seam), s * 1.69, 1.36, POD_Z));
    g.add(at(roundBox(...POD.size, paint.main, POD.bevel, 1), s * POD_X, 1.41, POD_Z));
    g.add(at(box(0.05, 0.06, POD.size[2], gold), s * (WELL.x + 0.02), 1.47, POD_Z));
    fender(g, paint, s * 2.15, 1, 0, s);
    g.add(piston([s * 1.6, 1.2, -0.68], [s * 1.95, 1.72, -1.18], 0.07, paint.metal, metal('chrome')));   // mudguard strut
    // front: a slit headlight on each side of the bridge
    g.add(at(box(0.5, 0.11, 0.05, glow(0xeaf8ff, 6)), s * 1.15, 1.2, 2.07));
    // back: a thruster (a metal nozzle with a glowing core) and a vent
    g.add(at(cylinder(0.24, 0.16, paint.metal, 10), s * 1.2, 1.15, -2.36, QUARTER, 0, 0));
    g.add(at(cylinder(0.15, 0.02, seam, 10), s * 1.2, 1.15, -2.44, QUARTER, 0, 0));
    g.add(at(box(0.5, 0.14, 0.12, dark), s * 0.6, 0.82, -2.26));
  }
  g.add(at(box(2 * WELL.x, 0.06, 0.05, gold), 0, 1.47, WELL.front + 0.02));              // the gold rim's front edge
  g.add(at(roundBox(2.6, 0.38, 0.32, paint.metal, 0.1, 1), 0, 0.8, 1.94));               // bumper with a glowing intake behind slats
  g.add(at(box(1.5, 0.16, 0.04, seam), 0, 0.8, 2.1));
  for (const x of [-0.54, -0.18, 0.18, 0.54]) g.add(at(box(0.07, 0.22, 0.06, paint.metal), x, 0.8, 2.12));
  for (const [y, z] of CASTERS) {                                                       // the casters: housing and ball
    g.add(at(cylinder(0.36, 0.3, paint.metal, 10), 0, 0.72, z));
    g.add(at(ball(CASTER_R, paint.metal, 8), 0, y, z));
  }
  g.add(bolts([[1.3, 1.5, -1.95], [-1.3, 1.5, -1.95], [1.3, 1.5, 1.85], [-1.3, 1.5, 1.85], [1.1, 0.8, 2.1, 'z'], [-1.1, 0.8, 2.1, 'z']], paint.metal, 0.12));
  return g;
}

PARTS.add({
  id: 'chassis-draw', family: 'chassis', mass: 3, power: 'motor', level: 1, draw: 2,
  paint: { main: 'peridot', metal: 'gunmetal', stripe: null },
  stripeZones: ['top'],
  size: [5.2, 2.3, 4.9],
  sockets: [
    { id: 'top', pos: [0, 1.5, 1.4], normal: [0, 1, 0], size: 'l' },
    { id: 'pen', pos: [0, 1.25, WELL.back], normal: [0, 0, 1], size: 'm' },
    { id: 'front', pos: [0, 1.25, 2.05], normal: [0, 0, 1], size: 'm' },
    { id: 'back', pos: [0, 1.25, -2.3], normal: [0, 0, -1], size: 'm' },
    { id: 'left', pos: [1.7, 1.25, 1.75], normal: [1, 0, 0], size: 'm' },
    { id: 'right', pos: [-1.7, 1.25, 1.75], normal: [-1, 0, 0], size: 'm' },
  ],
  collider: [
    { type: 'box', size: [3.4, 0.9, across(BLOCK).d], pos: [0, 1.05, across(BLOCK).z] },
    { type: 'box', size: [3.4, 0.9, across(BRIDGE).d], pos: [0, 1.05, across(BRIDGE).z] },
    { type: 'box', size: [1.05, 0.9, POD.size[2]], pos: [POD_X, 1.05, POD_Z] },
    { type: 'box', size: [1.05, 0.9, POD.size[2]], pos: [-POD_X, 1.05, POD_Z] },
    ...CASTERS.map(([y, z]) => ({ type: 'ball', r: CASTER_R, pos: [0, y, z], friction: 0.05 })),   // the casters slide
  ],
  links: CART,
  port: [-0.55, 1.5, -1.95], portDir: [0, 1, 0],
  sparkPoint: [0, 1.6, 1.4], smokePoint: [0, 1.7, -1.95],
  /** The cart's meshes; each wheel goes in a child named like its link. */
  build(look) {
    const g = bakePiece('chassis-draw', cartBody, look);
    if (look.stripe) for (const s of [1, -1]) g.add(at(stripes(look.pattern, look.stripe, POD), s * POD_X, 1.41, POD_Z));
    for (const [name, side] of [['wheelL', 1], ['wheelR', -1]]) {
      // (its tread turned half a block round: no block stands right at the bottom, a hair from where a spacer would change)
      g.add(linkGroup(name, CART[name]).add(bakePiece(`chassis-draw:${name}`, paint => at(new Group().add(sideWheel(paint, side, WHEEL4)), 0, 0, 0, Math.PI / 8), look)));
    }
    return g;
  },
});

/*
 * Bodies to build on. Their side sockets sit at the same AXLE height above their bottom, so a loose Hjól on a side
 * reaches exactly as far below the body as a Kúluhjól under it (PARTS.md "Wheels"): two wheels and a caster stand
 * level. On each side: left / right (a bit behind the middle: the drive axle) and left-front / right-front (for
 * four wheels); under it bottom-front and bottom-back for casters.
 */
const AXLE = 0.3;
const AXLE_Z = [-0.8, 1.1];                // the drive axle and the front axle (wheels 1.9 apart: they don't touch)

/** Metal axle mounts (a round boss with a glowing ring) on both sides at the side sockets; x = the side face. */
function axleMounts(g, paint, x) {
  for (const s of [1, -1]) {
    for (const z of AXLE_Z) {
      g.add(at(roundCylinder(0.3, 0.12, paint.metal, 0.04, 16), s * (x + 0.04), AXLE, z, 0, 0, QUARTER));
      g.add(at(tyre(0.26, 0.05, glow(CYAN, 3), 16), s * (x + 0.1), AXLE, z, 0, 0, QUARTER));
    }
  }
}

/** The side sockets at the axle mounts (their faces are 0.1 out from the side face x), and the casters' sockets. */
const wheelSockets = (x, bottomZ) => [
  { id: 'left', pos: [x + 0.1, AXLE, AXLE_Z[0]], normal: [1, 0, 0], size: 'm' },
  { id: 'right', pos: [-x - 0.1, AXLE, AXLE_Z[0]], normal: [-1, 0, 0], size: 'm' },
  { id: 'left-front', pos: [x + 0.1, AXLE, AXLE_Z[1]], normal: [1, 0, 0], size: 'm' },
  { id: 'right-front', pos: [-x - 0.1, AXLE, AXLE_Z[1]], normal: [-1, 0, 0], size: 'm' },
  { id: 'bottom-front', pos: [0, 0, bottomZ], normal: [0, -1, 0], size: 's' },
  { id: 'bottom-back', pos: [0, 0, -bottomZ], normal: [0, -1, 0], size: 's' },
];

/*
 * Plata (build plate): a flat, light deck to build anything on – four candy armour panels between flush metal
 * ribs (a 3 × 3 grid of sockets) on a metal frame, metal caps on the corners, a cyan light seam round it, axle mounts
 * on the sides, bumpers with slats and slit lights front and back. No wheels: he builds his own car from loose
 * wheels and a caster. Origin = the middle of its bottom. Paint: main = top panels; metal = frame, ribs, corner
 * caps, axle mounts, bumpers and bolts; stripe = over the top from front to back.
 */
const PLATE = { size: [3.4, 0.24, 3.8], bevel: 0.08, run: 'z', face: 'y' };

/** The plate's shapes. */
function plateShapes(paint) {
  const g = new Group(), seam = glow(CYAN, 2), dark = rubber();
  g.add(at(roundBox(3.6, 0.38, 4.0, paint.metal, 0.1, 1), 0, 0.19, 0));                 // frame
  g.add(at(box(3.5, 0.03, 3.9, seam), 0, 0.37, 0));                                     // light seam
  for (const x of [-0.875, 0.875]) {
    for (const z of [-0.975, 0.975]) g.add(at(roundBox(1.65, 0.24, 1.85, paint.main, PLATE.bevel, 2), x, 0.48, z));   // top panels
  }
  g.add(at(box(0.12, 0.22, 3.8, paint.metal), 0, 0.49, 0), at(box(3.4, 0.22, 0.12, paint.metal), 0, 0.49, 0));      // ribs
  for (const x of [-1.55, 1.55]) {
    for (const z of [-1.75, 1.75]) g.add(at(roundBox(0.6, 0.16, 0.6, paint.metal, 0.05, 1), x, 0.64, z));       // corner caps
  }
  axleMounts(g, paint, 1.8);
  for (const f of [1, -1]) {
    // a bumper on the front and the back: slats over a dark vent, a slit light on each side
    for (const x of [-1.25, 1.25]) g.add(at(box(0.6, 0.1, 0.04, f > 0 ? glow(0xeaf8ff, 6) : seam), x, 0.22, f * 2.01));
    g.add(at(box(1.2, 0.14, 0.04, dark), 0, 0.12, f * 2.005));
    for (const x of [-0.45, -0.15, 0.15, 0.45]) g.add(at(box(0.06, 0.2, 0.06, paint.metal), x, 0.12, f * 2.02));
  }
  const spots = [];
  for (const x of [1.55, -1.55]) for (const z of [-1.75, 1.75]) spots.push([x, 0.72, z]);
  g.add(bolts(spots, paint.metal, 0.1));
  return g;
}

/** The 3 × 3 grid of sockets on a top at height y, spots x and z apart: top, top-front-left, top-back … */
function topGrid(y, x, z) {
  const out = [];
  for (const [zName, zz] of [['front', z], ['', 0], ['back', -z]]) {
    for (const [xName, xx] of [['left', x], ['', 0], ['right', -x]]) {
      out.push({ id: ['top', zName, xName].filter(Boolean).join('-'), pos: [xx, y, zz], normal: [0, 1, 0], size: zName || xName ? 's' : 'l' });
    }
  }
  return out;
}

PARTS.add({
  id: 'chassis-plate', family: 'chassis', mass: 1.2, power: 'none',
  paint: { main: 'turquoise', metal: 'steel', stripe: null },
  stripeZones: ['top'],
  size: [4.0, 0.75, 4.1],
  sockets: [
    ...topGrid(0.6, 1.1, 1.3),
    { id: 'front', pos: [0, 0.28, 2.0], normal: [0, 0, 1], size: 'm' },
    { id: 'back', pos: [0, 0.28, -2.0], normal: [0, 0, -1], size: 'm' },
    ...wheelSockets(1.8, 1.5),
  ],
  collider: [{ type: 'box', size: [3.6, 0.6, 4.0], pos: [0, 0.3, 0] }],
  /** The plate's meshes (no moving pieces). */
  build(look) {
    const g = bakePiece('chassis-plate', plateShapes, look);
    if (look.stripe) g.add(at(stripes(look.pattern, look.stripe, PLATE), 0, 0.48, 0));
    return g;
  },
});

/*
 * Kassi (box): a sturdy armoured body with its weight low – a heavy metal skid plate under a candy armour box, metal
 * guards on its four upright corners, a cyan light seam round its waist and a metal rail along each side, glowing
 * vents behind slats on the front, cooling fins on the back, axle mounts on the sides and a metal turret ring with a
 * glowing ring on top (the top socket). Sockets on every face, and on the top's corners. Origin = the middle of its
 * bottom. Paint: main = the armour box and the turret's cap; metal = skid plate, corner guards, rails, axle mounts,
 * turret ring, slats, fins and bolts; stripe = over the box from front to back.
 */
const BOX = { size: [3.0, 1.3, 3.6], bevel: 0.24, run: 'z', face: 'y' };

/** The box's shapes. */
function boxShapes(paint) {
  const g = new Group(), seam = glow(CYAN, 2);
  g.add(at(roundBox(3.2, 0.4, 3.8, paint.metal, 0.12, 1), 0, 0.2, 0));                  // skid plate
  g.add(at(roundBox(...BOX.size, paint.main, BOX.bevel, 2), 0, 1.05, 0));                // armour box
  g.add(at(box(3.03, 0.05, 3.63, seam), 0, 0.62, 0));                                   // light seam round the waist
  g.add(at(roundCylinder(0.62, 0.1, paint.metal, 0.04, 16), 0, 1.71, 0));               // turret ring
  g.add(at(cylinder(0.42, 0.04, paint.main, 16), 0, 1.76, 0));                          // its candy cap
  g.add(at(tyre(0.66, 0.05, seam, 16), 0, 1.7, 0));                                     // its light ring
  for (const x of [-1.4, 1.4]) {
    g.add(at(box(0.1, 0.12, 2.7, paint.metal), x * 1.08, 1.32, 0));                     // side rail
    for (const z of [-1.7, 1.7]) g.add(at(roundBox(0.4, 1.15, 0.4, paint.metal, 0.08, 1), x, 1.0, z));   // corner guard
  }
  axleMounts(g, paint, 1.6);
  for (const s of [1, -1]) {
    // front: a glowing vent behind slats on each side of the middle socket
    g.add(at(box(0.7, 0.36, 0.04, seam), s * 0.85, 1.05, 1.8));
    for (const x of [0.6, 0.85, 1.1]) g.add(at(box(0.07, 0.46, 0.07, paint.metal), s * x, 1.05, 1.82));
  }
  for (const y of [0.85, 1.05, 1.25]) {                                                 // back: cooling fins beside the socket
    for (const s of [1, -1]) g.add(at(box(0.9, 0.08, 0.12, paint.metal), s * 0.85, y, -1.83));
  }
  g.add(bolts([[1.4, 1.4, 1.9, 'z'], [-1.4, 1.4, 1.9, 'z'], [1.4, 1.4, -1.9, 'z'], [-1.4, 1.4, -1.9, 'z'],
    [0.52, 1.76, 0], [-0.52, 1.76, 0], [0, 1.76, 0.52], [0, 1.76, -0.52]], paint.metal, 0.08));
  return g;
}

PARTS.add({
  id: 'chassis-box', family: 'chassis', mass: 2.5, power: 'none',
  paint: { main: 'amethyst', metal: 'gunmetal', stripe: null },
  stripeZones: ['top'],
  size: [3.6, 1.8, 3.9],
  sockets: [
    { id: 'top', pos: [0, 1.78, 0], normal: [0, 1, 0], size: 'l' },
    { id: 'top-front-left', pos: [0.95, 1.7, 1.2], normal: [0, 1, 0], size: 's' },
    { id: 'top-front-right', pos: [-0.95, 1.7, 1.2], normal: [0, 1, 0], size: 's' },
    { id: 'top-back-left', pos: [0.95, 1.7, -1.2], normal: [0, 1, 0], size: 's' },
    { id: 'top-back-right', pos: [-0.95, 1.7, -1.2], normal: [0, 1, 0], size: 's' },
    { id: 'front', pos: [0, 1.05, 1.8], normal: [0, 0, 1], size: 'm' },
    { id: 'back', pos: [0, 1.05, -1.8], normal: [0, 0, -1], size: 'm' },
    ...wheelSockets(1.6, 1.4),
  ],
  // two shapes of the same weight: the skid plate low down carries half of it, so the box's weight sits low
  collider: [
    { type: 'box', size: [3.2, 0.4, 3.8], pos: [0, 0.2, 0] },
    { type: 'box', size: [3.0, 1.3, 3.6], pos: [0, 1.05, 0] },
  ],
  /** The box's meshes (no moving pieces). */
  build(look) {
    const g = bakePiece('chassis-box', boxShapes, look);
    if (look.stripe) g.add(at(stripes(look.pattern, look.stripe, BOX), 0, 1.05, 0));
    return g;
  },
});
