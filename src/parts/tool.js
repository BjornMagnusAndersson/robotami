/* ---------------------------------------------------------------
   Tool family (Armar og verkfæri): arms and the things on their ends.
   --------------------------------------------------------------- */
import { Group } from 'three/webgpu';
import { at, box, roundBox, cylinder, roundCylinder, piston, bolts } from '../gfx/shapes.js';
import { bakePiece } from '../gfx/merge.js';
import { stripes } from '../gfx/stripes.js';
import { glow, metal, rubber } from '../gfx/paint.js';
import { PARTS, linkGroup } from './registry.js';

const QUARTER = Math.PI / 2;
const CYAN = 0x3fd8ff;                     // power glows cyan (the HUD's cyan)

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
  id: 'arm-short', family: 'tool', mass: 0.25, power: 'none',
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

/** A claw finger link on the knuckle at x (side 1 = left, +X). Positive angles open it (it swings outward). */
const finger = side => ({
  pos: [side * 0.42, 0.72, 0], axis: [0, 0, -side], joint: 'finger', mass: 0.06, limits: [-0.12, 0.7],
  collider: [{ type: 'box', size: [0.32, 1.2, 0.5], pos: [-side * 0.08, 0.6, 0] }],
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
 * piece). Paint: main = palm and finger segments; metal = wrist, axles, joints, pistons, tips and bolts.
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
  links: CLAW,
  port: [0, 0.45, -0.38], portDir: [0, 0, -1],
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
