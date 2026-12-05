// @ts-check
/* ---------------------------------------------------------------
   Power family (Orka): power sources. A source's `level` is the
   strength (⚡) it gives, `capacity` (Afl) how much can run at the
   same time, `energy` (Orka) how long it lasts and `refill` how many
   seconds of rest fill it up again (a solar cell – `light` – fills
   whenever it stands in the light instead). The rules: src/sim/power.js
   and DESIGN.md "Power and wires".
     power-aa         the starter: enough for a car with an arm
     power-pack       bigger and stronger, lasts long, heavy
     power-lightning  very strong (⚡⚡⚡) and light, but soon empty
     power-burst      gives a great deal at once for a moment, then fills up in seconds
     power-solar      weak, but never runs out in the light
   --------------------------------------------------------------- */
import { Group } from 'three/webgpu';
import { at, box, roundBox, cylinder, roundCylinder, capsule, bolts } from '../gfx/shapes.js';
import { bakePiece } from '../gfx/merge.js';
import { stripes } from '../gfx/stripes.js';
import { glow, glass, metal } from '../gfx/paint.js';
import { PARTS } from './registry.js';

const QUARTER = Math.PI / 2;
const BLUE = 0x3fd8ff;                     // power glows blue
const GOLD = 0xffc247;                     // …and lightning gold

/*
 * Rafhlöðubox (AA battery box), a power cell: an armoured box in a metal cradle, with chunky metal end caps. On
 * its outside face three glowing blue energy cells lie under black glass in a metal cage (power = blue); a gold
 * knob on the front is the power-out port, with three charge lights beside it; turned so a brass terminal on one of
 * its ends faces further up, the cable takes that instead (twinPorts). Paint: main = the box; metal = cradle, end
 * caps, cage and bolts; stripe = round the box, under the cells.
 */
const BOX = { size: [1.66, 0.8, 1.3], bevel: 0.2, run: 'z', face: 'y', loop: true };

/** The battery box's shapes. */
function cellShapes(paint) {
  const g = new Group(), cell = glow(BLUE, 3);
  g.add(at(roundBox(1.5, 0.16, 1.05, paint.metal, 0.06, 1), 0, 0.08, 0));               // cradle
  g.add(at(roundBox(...BOX.size, paint.main, BOX.bevel, 2), 0, 0.55, 0));                // box
  for (const s of [1, -1]) {
    g.add(at(roundBox(0.24, 0.86, 1.2, paint.metal, 0.08, 1), s * 0.9, 0.55, 0));        // end cap
    g.add(at(cylinder(0.2, 0.12, metal('brass'), 12), s * 1.0, 0.55, 0, 0, 0, QUARTER));    // terminal
  }
  g.add(at(roundBox(1.3, 0.06, 0.84, glass(), 0.03, 1), 0, 0.96, 0));                   // window
  for (const x of [-0.36, 0, 0.36]) g.add(at(capsule(0.11, 0.52, cell, 8), x, 0.97, 0, QUARTER, 0, 0));   // energy cells
  for (const z of [-0.22, 0.22]) g.add(at(box(1.34, 0.06, 0.08, paint.metal), 0, 1.05, z));             // cage bars
  g.add(at(cylinder(0.17, 0.2, metal('brass'), 16), 0.55, 0.55, 0.75, QUARTER, 0, 0));   // power out (gold)
  for (const x of [-0.5, -0.3, -0.1]) g.add(at(box(0.12, 0.08, 0.04, cell), x, 0.62, 0.66));   // charge lights
  g.add(bolts([[0.66, 0.16, 0.42], [-0.66, 0.16, 0.42], [0.66, 0.16, -0.42], [-0.66, 0.16, -0.42]], paint.metal, 0.09));
  return g;
}

PARTS.add({
  id: 'power-aa', family: 'power', mass: 0.8, power: 'source', level: 1, capacity: 5, energy: 8, refill: 30,
  paint: { main: 'sapphire', metal: 'steel', stripe: null },
  stripeZones: ['band'],
  size: [2.1, 1.05, 1.7],
  sockets: [],
  collider: [{ type: 'box', size: [1.8, 0.95, 1.3], pos: [0, 0.475, 0] }],
  port: [0.55, 0.55, 0.85], portDir: [0, 0, 1], twinPorts: [{ pos: [-1.06, 0.55, 0], dir: [-1, 0, 0] }, { pos: [1.06, 0.55, 0], dir: [1, 0, 0] }],
  sparkPoint: [0, 1, 0], smokePoint: [0, 1.1, 0],
  /** The battery box's meshes (no moving pieces). */
  build(look) {
    const g = bakePiece('power-aa', cellShapes, look);
    if (look.stripe) g.add(at(stripes(look.pattern, look.stripe, BOX), 0, 0.55, 0));
    return g;
  },
});

/*
 * Hleðslupakki (power pack): a big, heavy battery – a tall armoured block between two thick metal shoulders with a
 * carrying bar over the top. Under black glass on its front five blue charge bars stand in a row, like a gauge; the
 * gold knob beside them is the power-out port; turned so a brass terminal on one of its shoulders faces further up,
 * the cable takes that instead (twinPorts). Paint: main = the block; metal = shoulders, bar, foot and bolts; stripe =
 * round the block.
 */
const PACK = { size: [1.7, 1.2, 1.4], bevel: 0.24, run: 'z', face: 'y', loop: true };

/** The power pack's shapes. */
function packShapes(paint) {
  const g = new Group(), cell = glow(BLUE, 3);
  g.add(at(roundBox(1.9, 0.18, 1.2, paint.metal, 0.07, 1), 0, 0.09, 0));                 // foot plate
  g.add(at(roundBox(...PACK.size, paint.main, PACK.bevel, 2), 0, 0.76, 0));               // block
  for (const s of [1, -1]) {
    g.add(at(roundBox(0.3, 1.3, 1.5, paint.metal, 0.1, 1), s * 0.95, 0.76, 0));           // shoulder
    g.add(at(roundCylinder(0.13, 0.5, paint.metal, 0.04, 8), s * 0.62, 1.5, 0));         // bar post
    g.add(at(cylinder(0.22, 0.12, metal('brass'), 12), s * 1.11, 0.76, 0, 0, 0, QUARTER)); // terminal
  }
  g.add(at(capsule(0.12, 1.24, paint.metal, 8), 0, 1.74, 0, 0, 0, QUARTER));             // carrying bar
  g.add(at(roundBox(1.02, 0.62, 0.06, glass(), 0.03, 1), -0.2, 0.84, 0.71));              // gauge window
  for (let i = 0; i < 5; i++) g.add(at(box(0.13, 0.42, 0.04, cell), -0.56 + i * 0.18, 0.84, 0.72));   // charge bars
  g.add(at(cylinder(0.19, 0.22, metal('brass'), 16), 0.56, 0.84, 0.76, QUARTER, 0, 0));   // power out (gold)
  g.add(bolts([[0.74, 0.18, 0.44], [-0.74, 0.18, 0.44], [0.74, 0.18, -0.44], [-0.74, 0.18, -0.44]], paint.metal, 0.1));
  return g;
}

PARTS.add({
  id: 'power-pack', family: 'power', mass: 1.6, power: 'source', level: 2, capacity: 8, energy: 16, refill: 40,
  paint: { main: 'aquamarine', metal: 'steel', stripe: null },
  stripeZones: ['band'],
  size: [2.3, 1.9, 1.8],
  sockets: [],
  collider: [{ type: 'box', size: [2.2, 1.4, 1.5], pos: [0, 0.7, 0] }, { type: 'box', size: [1.5, 0.46, 0.3], pos: [0, 1.63, 0] }],
  port: [0.56, 0.84, 0.87], portDir: [0, 0, 1], twinPorts: [{ pos: [-1.17, 0.76, 0], dir: [-1, 0, 0] }, { pos: [1.17, 0.76, 0], dir: [1, 0, 0] }],
  sparkPoint: [0, 1.4, 0], smokePoint: [0, 1.5, 0],
  /** The power pack's meshes (no moving pieces). */
  build(look) {
    const g = bakePiece('power-pack', packShapes, look);
    if (look.stripe) g.add(at(stripes(look.pattern, look.stripe, PACK), 0, 0.76, 0));
    return g;
  },
});

/*
 * Eldingarpakki (lightning pack): a flat, light slab with slanted metal fins at both ends – and a big gold lightning
 * bolt glowing under glass on its top. Very strong (⚡⚡⚡), soon empty. A gold power-out knob on its front and one on
 * its back: the cable takes the one facing further up – the front one when they are level (twinPorts). Paint: main =
 * the slab; metal = rails, fins and bolts; stripe = round the slab.
 */
const SLAB = { size: [1.7, 0.62, 1.3], bevel: 0.2, run: 'x', face: 'z', loop: false };
// the lightning bolt, as three slanted bars: [x, z, length, turn round the up axis]
const BOLT = [[-0.36, -0.13, 0.62, -0.5], [0, 0, 0.5, 0.62], [0.36, 0.13, 0.62, -0.5]];

/** The lightning pack's shapes. */
function lightningShapes(paint) {
  const g = new Group(), bolt = glow(GOLD, 4);
  g.add(at(roundBox(...SLAB.size, paint.main, SLAB.bevel, 2), 0, 0.41, 0));               // slab
  for (const s of [1, -1]) {
    g.add(at(roundBox(0.22, 0.2, 1.36, paint.metal, 0.07, 1), s * 0.72, 0.1, 0));          // rail (it stands on two)
    for (const z of [-0.42, 0, 0.42]) g.add(at(box(0.3, 0.5, 0.14, paint.metal), s * 0.88, 0.45, z, 0, 0, s * -0.3));   // fins
  }
  g.add(at(roundBox(1.3, 0.06, 0.92, glass(), 0.03, 1), 0, 0.73, 0));                     // window
  for (const [x, z, len, turn] of BOLT) g.add(at(box(len, 0.07, 0.2, bolt), x, 0.75, z, 0, turn, 0));   // the bolt
  for (const s of [1, -1]) g.add(at(cylinder(0.17, 0.2, metal('brass'), 16), s * 0.5, 0.41, s * 0.7, QUARTER, 0, 0));   // power out (gold), front and back
  for (const x of [-0.5, -0.3, -0.1]) g.add(at(box(0.12, 0.08, 0.04, bolt), x, 0.44, 0.66));   // charge lights
  g.add(bolts([[0.5, 0.74, 0.54], [-0.5, 0.74, 0.54], [0.5, 0.74, -0.54], [-0.5, 0.74, -0.54]], paint.metal, 0.08));
  return g;
}

PARTS.add({
  id: 'power-lightning', family: 'power', mass: 0.7, power: 'source', level: 3, capacity: 10, energy: 2, refill: 20,
  paint: { main: 'amethyst', metal: 'gunmetal', stripe: null },
  stripeZones: ['band'],
  size: [2.2, 0.85, 1.65],
  sockets: [],
  collider: [{ type: 'box', size: [2, 0.76, 1.36], pos: [0, 0.38, 0] }],
  port: [0.5, 0.41, 0.8], portDir: [0, 0, 1], twinPorts: [{ pos: [-0.5, 0.41, -0.8], dir: [0, 0, -1] }],
  sparkPoint: [0, 0.8, 0], smokePoint: [0, 0.9, 0],
  /** The lightning pack's meshes (no moving pieces). */
  build(look) {
    const g = bakePiece('power-lightning', lightningShapes, look);
    if (look.stripe) g.add(at(stripes(look.pattern, look.stripe, SLAB), 0, 0.41, 0));
    return g;
  },
});

/*
 * Skotkubbur (burst block): a small block with two fat capacitor cans standing on it, each with glowing blue rings
 * and a domed metal cap, joined by a brass bridge. It gives a great deal at once, for a moment. A gold power-out knob
 * on its front and one on each side (eight-sided, for its triangle budget): the cable takes the one facing
 * further up – the front one when they are level (twinPorts). Paint: main = the block; metal = the cans' caps and the
 * corner guards; stripe = round the block.
 */
const CUBE = { size: [1.4, 0.7, 1.2], bevel: 0.2, run: 'x', face: 'z', loop: false };

/** The burst block's shapes. */
function burstShapes(paint) {
  const g = new Group(), rings = glow(BLUE, 2);
  g.add(at(roundBox(...CUBE.size, paint.main, CUBE.bevel, 2), 0, 0.35, 0));               // block
  for (const s of [1, -1]) {
    g.add(at(roundCylinder(0.34, 0.62, metal('gunmetal'), 0.05, 12), s * 0.36, 0.99, 0));  // can
    for (const y of [0.84, 0.99, 1.14]) g.add(at(cylinder(0.35, 0.05, rings, 12), s * 0.36, y, 0));   // its glowing rings
    g.add(at(roundCylinder(0.26, 0.14, paint.metal, 0.06, 10), s * 0.36, 1.34, 0));       // cap
    for (const z of [1, -1]) g.add(at(box(0.18, 0.7, 0.18, paint.metal), s * 0.66, 0.37, z * 0.56));   // corner guard
  }
  g.add(at(roundBox(0.6, 0.1, 0.2, metal('brass'), 0.04, 1), 0, 1.43, 0));                // bridge
  g.add(at(cylinder(0.17, 0.2, metal('brass'), 8), 0, 0.36, 0.64, QUARTER, 0, 0));        // power out (gold)
  for (const s of [1, -1]) g.add(at(cylinder(0.17, 0.2, metal('brass'), 8), s * 0.64, 0.36, 0, 0, 0, QUARTER));   // its twins, on its sides
  return g;
}

PARTS.add({
  id: 'power-burst', family: 'power', mass: 0.4, power: 'source', level: 3, capacity: 20, energy: 0.02, refill: 3,
  paint: { main: 'ruby', metal: 'steel', stripe: null },
  stripeZones: ['band'],
  size: [1.6, 1.5, 1.5],
  sockets: [],
  collider: [{ type: 'box', size: [1.5, 0.72, 1.3], pos: [0, 0.36, 0] }, { type: 'box', size: [1.4, 0.76, 0.7], pos: [0, 1.1, 0] }],
  port: [0, 0.36, 0.74], portDir: [0, 0, 1], twinPorts: [{ pos: [-0.74, 0.36, 0], dir: [-1, 0, 0] }, { pos: [0.74, 0.36, 0], dir: [1, 0, 0] }],
  sparkPoint: [0, 1.4, 0], smokePoint: [0, 1.5, 0],
  /** The burst block's meshes (no moving pieces). */
  build(look) {
    const g = bakePiece('power-burst', burstShapes, look);
    if (look.stripe) g.add(at(stripes(look.pattern, look.stripe, CUBE), 0, 0.35, 0));
    return g;
  },
});

/*
 * Sólarsella (solar cell): a wide panel of blue cells on dark glass, under a metal grid, in a chunky frame, tilted towards
 * the light on a short metal neck and a round foot. Weak, but it never runs out in the light – and like a real solar cell
 * it stores almost nothing (Orka 0.005: a third of a second for the car base), so in the shade its parts crawl at
 * once (tired, src/sim/power.js) until light falls on it again (the shade, lesson 66). A gold power-out knob on
 * the front of its foot and one on the back: the cable takes the one facing further up – the front one when they are
 * level (twinPorts). Paint: main = the frame; metal = foot, neck, hinge and the grid; no stripes (the panel is all
 * glass).
 */
const TILT = 0.4;                          // the panel leans towards the front by this (radians)

/** The solar cell's shapes. */
function solarShapes(paint) {
  const g = new Group(), cell = glow(0x2f6dff, 1.6), panel = new Group();
  g.add(at(roundCylinder(0.5, 0.2, paint.metal, 0.06, 20), 0, 0.1, 0));                   // foot
  g.add(at(roundCylinder(0.2, 0.5, paint.metal, 0.05, 14), 0, 0.42, 0));                  // neck
  g.add(at(capsule(0.17, 0.5, paint.metal, 10), 0, 0.68, 0, 0, 0, QUARTER));              // hinge
  panel.add(roundBox(2, 0.2, 1.4, paint.main, 0.09, 2));                                  // frame
  for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) panel.add(at(box(0.4, 0.03, 0.36, cell), -0.66 + i * 0.44, 0.135, -0.4 + k * 0.4));   // cells
  panel.add(at(roundBox(1.8, 0.05, 1.22, glass(), 0.02, 1), 0, 0.1, 0));                  // dark glass under them
  for (const x of [-0.44, 0, 0.44]) panel.add(at(box(0.04, 0.03, 1.2, paint.metal), x, 0.15, 0));    // grid
  for (const z of [-0.2, 0.2]) panel.add(at(box(1.78, 0.03, 0.04, paint.metal), 0, 0.15, z));
  g.add(at(panel, 0, 0.84, 0, TILT, 0, 0));
  for (const z of [0.52, -0.52]) g.add(at(cylinder(0.15, 0.18, metal('brass'), 16), 0, 0.14, z, QUARTER, 0, 0));   // power out (gold), front and back
  return g;
}

PARTS.add({
  id: 'power-solar', family: 'power', mass: 0.4, power: 'source', level: 1, capacity: 1.5, energy: 0.005, light: true,
  paint: { main: 'citrine', metal: 'steel', stripe: null },
  size: [2.1, 1.3, 1.6],
  sockets: [],
  collider: [{ type: 'cylinder', r: 0.5, h: 0.6, pos: [0, 0.3, 0] }, { type: 'box', size: [2, 0.24, 1.4], pos: [0, 0.84, 0], rot: [TILT, 0, 0] }],
  port: [0, 0.14, 0.6], portDir: [0, 0, 1], twinPorts: [{ pos: [0, 0.14, -0.6], dir: [0, 0, -1] }],
  sparkPoint: [0, 1, 0], smokePoint: [0, 1.1, 0],
  /** The solar cell's meshes (no moving pieces). */
  build: look => bakePiece('power-solar', solarShapes, look),
});
