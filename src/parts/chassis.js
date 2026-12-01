/* ---------------------------------------------------------------
   Chassis family (Undirvagn): ready-made bases with their wheels and
   motors already in place.
   --------------------------------------------------------------- */
import { Group } from 'three/webgpu';
import { at, box, roundBox, cylinder, ball, tyre, piston, bolts } from '../gfx/shapes.js';
import { bakePiece } from '../gfx/merge.js';
import { stripes } from '../gfx/stripes.js';
import { rubber, glow, metal } from '../gfx/paint.js';
import { PARTS, linkGroup } from './registry.js';

const QUARTER = Math.PI / 2;
const CYAN = 0x3fd8ff;                     // power glows cyan (the HUD's cyan)

/** A driven wheel link at pos: a fat tyre (radius 1) spinning about X, with its motor inside the chassis. */
const wheel = pos => ({
  pos, axis: [1, 0, 0], joint: 'motor', mass: 0.5,
  collider: [{ type: 'cylinder', r: 1, h: 0.85, rot: [0, 0, QUARTER] }],
});

/**
 * One wheel's shapes, around its axle: a black tyre with chunky tread blocks in a zigzag, a candy rim in the main
 * paint, and on the outside a metal hub ring, a glowing cyan power ring and a metal cap with three spokes across
 * the glow (a turbine). side = 1 on the left (+X), -1 on the right.
 */
function wheelShapes(paint, side) {
  const g = new Group(), dark = rubber(), out = side * 0.43;
  g.add(at(tyre(0.93, 0.85, dark, 20), 0, 0, 0, 0, 0, QUARTER));
  for (let i = 0; i < 10; i++) {                                            // tread blocks, left and right in turn
    const a = (i / 10) * Math.PI * 2;
    g.add(at(box(0.42, 0.12, 0.3, dark), (i % 2 ? 0.2 : -0.2), Math.sin(a) * 0.94, Math.cos(a) * 0.94, QUARTER - a, 0, 0));
  }
  g.add(at(cylinder(0.64, 0.76, paint.main, 16), 0, 0, 0, 0, 0, QUARTER));     // rim
  g.add(at(cylinder(0.44, 0.8, paint.metal, 12), 0, 0, 0, 0, 0, QUARTER));     // hub ring
  g.add(at(cylinder(0.36, 0.82, glow(CYAN, 3), 16), 0, 0, 0, 0, 0, QUARTER));  // power ring
  g.add(at(cylinder(0.17, 0.9, paint.metal, 12), 0, 0, 0, 0, 0, QUARTER));     // cap
  for (let i = 0; i < 3; i++) {                                             // spokes across the glow
    const a = (i / 3) * Math.PI * 2;
    g.add(at(box(0.05, 0.3, 0.1, paint.metal), out, Math.sin(a) * 0.27, Math.cos(a) * 0.27, QUARTER - a, 0, 0));
  }
  return g;
}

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
      g.add(linkGroup(name, CAR3[name]).add(bakePiece(`chassis-car3:${name}`, paint => wheelShapes(paint, side), look)));
    }
    return g;
  },
});
