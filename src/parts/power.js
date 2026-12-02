// @ts-check
/* ---------------------------------------------------------------
   Power family (Orka): power sources. A source's `level` is the
   strength (⚡) it gives, `capacity` (Afl) how much can run at the
   same time and `energy` (Orka) how long it lasts. See DESIGN.md
   "Power and wires".
   --------------------------------------------------------------- */
import { Group } from 'three/webgpu';
import { at, box, roundBox, cylinder, capsule, bolts } from '../gfx/shapes.js';
import { bakePiece } from '../gfx/merge.js';
import { stripes } from '../gfx/stripes.js';
import { glow, glass, metal } from '../gfx/paint.js';
import { PARTS } from './registry.js';

const QUARTER = Math.PI / 2;
const BLUE = 0x3fd8ff;                     // power glows blue

/*
 * Rafhlöðubox (AA battery box), a power cell: an armoured box in a metal cradle, with chunky metal end caps. On
 * its outside face three glowing blue energy cells lie under black glass in a metal cage (power = blue); a gold
 * knob on the front is the power-out port, with three charge lights beside it. Paint: main = the box; metal =
 * cradle, end caps, cage and bolts; stripe = round the box, under the cells.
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
  id: 'power-aa', family: 'power', mass: 0.8, power: 'source', level: 1, capacity: 3, energy: 5,
  paint: { main: 'sapphire', metal: 'steel', stripe: null },
  stripeZones: ['band'],
  size: [2.1, 1.05, 1.7],
  sockets: [],
  collider: [{ type: 'box', size: [1.8, 0.95, 1.3], pos: [0, 0.475, 0] }],
  port: [0.55, 0.55, 0.85], portDir: [0, 0, 1],
  sparkPoint: [0, 1, 0], smokePoint: [0, 1.1, 0],
  /** The battery box's meshes (no moving pieces). */
  build(look) {
    const g = bakePiece('power-aa', cellShapes, look);
    if (look.stripe) g.add(at(stripes(look.pattern, look.stripe, BOX), 0, 0.55, 0));
    return g;
  },
});
