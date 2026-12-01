/* ---------------------------------------------------------------
   Power family (Orka): power sources. A source's `level` is the
   strength (⚡) it gives, `capacity` (Afl) how much can run at the
   same time and `energy` (Orka) how long it lasts. See DESIGN.md
   "Power and wires".
   --------------------------------------------------------------- */
import { Group } from 'three/webgpu';
import { at, roundBox, cylinder, roundCylinder, bolts } from '../gfx/shapes.js';
import { stripes } from '../gfx/stripes.js';
import { glow, glass, metal } from '../gfx/paint.js';
import { PARTS } from './registry.js';

const QUARTER = Math.PI / 2;
const BLUE = 0x3fd8ff;                     // power glows blue

/*
 * Rafhlöðubox (AA battery box): a rounded box on a metal mounting plate. Its outside face has a black glass
 * window with three glowing blue charge bars (power = blue); round metal terminals sit on both ends and a gold
 * knob is the power-out port. Paint: main = the box; metal = plate, terminals and bolts; stripe = round the box,
 * under the window.
 */
const BOX = { size: [1.8, 0.8, 1.3], bevel: 0.3, run: 'z', face: 'y', loop: true };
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
    const g = new Group(), bar = glow(BLUE, 3);
    g.add(at(roundBox(1.5, 0.16, 1.05, look.metal, 0.06, 1), 0, 0.08, 0));          // mounting plate
    g.add(at(roundBox(...BOX.size, look.main, BOX.bevel, 2), 0, 0.55, 0));               // box
    if (look.stripe) g.add(at(stripes(look.pattern, look.stripe, BOX), 0, 0.55, 0));
    g.add(at(roundBox(1.35, 0.06, 0.8, glass(), 0.03, 1), 0, 0.95, 0));              // window
    for (const x of [-0.44, 0, 0.44]) g.add(at(roundBox(0.34, 0.08, 0.62, bar, 0.04, 1), x, 0.98, 0));
    for (const side of [1, -1]) g.add(at(roundCylinder(0.32, 0.16, look.metal, 0.06, 20), side * 0.96, 0.55, 0, 0, 0, QUARTER));
    g.add(at(cylinder(0.17, 0.2, metal('brass'), 16), 0.55, 0.55, 0.75, QUARTER, 0, 0));   // power out (gold)
    g.add(bolts([[0.76, 0.93, 0.48], [-0.76, 0.93, 0.48], [0.76, 0.93, -0.48], [-0.76, 0.93, -0.48]], look.metal, 0.1));
    return g;
  },
});
