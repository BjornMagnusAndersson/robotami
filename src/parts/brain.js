// @ts-check
/* ---------------------------------------------------------------
   Brain family (Heili): one per robot. It numbers the parts, has a
   built-in tilt sensor and runs the programs. It talks to the other
   parts wirelessly, so it needs no power wire. `ports` = how many
   parts it can give orders to (a side of wheels is one, lights none:
   src/parts/drive.js).
   --------------------------------------------------------------- */
import { Group } from 'three/webgpu';
import { at, box, roundBox, cylinder, roundCylinder, capsule, ball, rod, tyre, bolts } from '../gfx/shapes.js';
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

/** The two eyes in the robot's light colour, round their middle (a place blinks them by squashing their group). */
function eyeShapes(hex) {
  const g = new Group(), eye = glow(hex, 8);
  for (const x of [-0.47, 0.47]) g.add(at(capsule(0.15, 0.34, eye, 10), x, 0, 0, 0, 0, QUARTER));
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
