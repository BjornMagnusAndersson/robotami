/* ---------------------------------------------------------------
   Tool family (Armar og verkfæri): arms and the things on their ends.
   --------------------------------------------------------------- */
import { Group } from 'three/webgpu';
import { at, roundBox, cylinder, roundCylinder, bolts } from '../gfx/shapes.js';
import { stripes } from '../gfx/stripes.js';
import { PARTS, linkGroup } from './registry.js';

const QUARTER = Math.PI / 2;

/*
 * Stuttur armur (short arm): a stiff, chunky arm segment with round metal collars at both ends and a socket at
 * its far end. Paint: main = the arm; metal = collars and bolts; stripe = along the arm, front and back (bands
 * go round it).
 */
const ARM = { size: [0.72, 1.3, 0.72], bevel: 0.3, run: 'y', face: 'z', loop: true };
PARTS.add({
  id: 'arm-short', family: 'tool', mass: 0.25, power: 'none',
  paint: { main: 'emerald', metal: 'steel', stripe: null },
  stripeZones: ['band'],
  size: [0.95, 1.6, 0.95],
  sockets: [{ id: 'end', pos: [0, 1.6, 0], normal: [0, 1, 0], size: 's' }],
  collider: [{ type: 'box', size: [0.72, 1.6, 0.72], pos: [0, 0.8, 0] }],
  /** The arm's meshes (no moving pieces). */
  build(look) {
    const g = new Group();
    for (const y of [0.1, 1.5]) g.add(at(roundCylinder(0.45, 0.2, look.metal, 0.07, 24), 0, y, 0));   // collars
    g.add(at(roundBox(...ARM.size, look.main, ARM.bevel, 3), 0, 0.8, 0));
    if (look.stripe) g.add(at(stripes(look.pattern, look.stripe, ARM), 0, 0.8, 0));
    g.add(bolts([[0.36, 0.48, 0, 'x'], [-0.36, 0.48, 0, 'x'], [0.36, 1.12, 0, 'x'], [-0.36, 1.12, 0, 'x']], look.metal, 0.11));
    return g;
  },
});

/** A claw finger link on the knuckle at x (side 1 = left, +X). Positive angles open it (it swings outward). */
const finger = side => ({
  pos: [side * 0.42, 0.72, 0], axis: [0, 0, -side], joint: 'finger', mass: 0.06, limits: [-0.12, 0.7],
  collider: [{ type: 'box', size: [0.32, 1.2, 0.5], pos: [-side * 0.08, 0.6, 0] }],
});

/** One finger's meshes around its knuckle: a fat painted finger with a metal tip bent inward. */
function fingerMeshes(look, side) {
  const g = new Group();
  g.add(at(cylinder(0.24, 0.52, look.main, 20), 0, 0, 0, QUARTER, 0, 0));                 // knuckle
  g.add(at(roundBox(0.32, 0.7, 0.5, look.main, 0.14, 2), 0, 0.38, 0));
  g.add(at(roundBox(0.3, 0.6, 0.46, look.metal, 0.13, 1), -side * 0.11, 0.94, 0, 0, 0, side * 0.38));
  return g;
}

/*
 * Kló (claw): a palm on a metal wrist with two fat fingers on metal knuckle axles. The fingers open and close
 * (each is its own moving piece). Paint: main = palm and fingers; metal = wrist, axles, fingertips and bolts.
 */
const CLAW = { fingerL: finger(1), fingerR: finger(-1) };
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
    const g = new Group();
    g.add(at(roundCylinder(0.42, 0.22, look.metal, 0.07, 24), 0, 0.11, 0));             // wrist
    g.add(at(roundBox(1.25, 0.5, 0.75, look.main, 0.2, 2), 0, 0.45, 0));                   // palm
    for (const side of [1, -1]) g.add(at(cylinder(0.17, 0.82, look.metal, 16), side * 0.42, 0.72, 0, QUARTER, 0, 0));
    g.add(bolts([[0.42, 0.72, 0.41, 'z'], [-0.42, 0.72, 0.41, 'z'], [0.42, 0.72, -0.41, 'z'], [-0.42, 0.72, -0.41, 'z']], look.metal, 0.1));
    for (const [name, side] of [['fingerL', 1], ['fingerR', -1]]) g.add(linkGroup(name, CLAW[name]).add(fingerMeshes(look, side)));
    return g;
  },
});
