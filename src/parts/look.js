// @ts-check
/* ---------------------------------------------------------------
   Look family (Skraut): parts that are for show – lights and other
   fun. They carry nothing and move nothing; some use power.
   --------------------------------------------------------------- */
import { Group } from 'three/webgpu';
import { at, roundBox, cylinder, roundCylinder, ball, tyre, rod, capsule, bolts } from '../gfx/shapes.js';
import { bakePiece } from '../gfx/merge.js';
import { glow, chase, gem, glass } from '../gfx/paint.js';
import { PARTS } from './registry.js';

const QUARTER = Math.PI / 2;
const CYAN = 0x3fd8ff;                     // power glows cyan (the HUD's cyan)

/*
 * Ljósaborði (light bar, a gift part): a candy bar on a bolted metal rail with five fat round lamps in metal collars
 * along its top, metal end caps and a glossy black strip down its front. The lamps glow in the robot's light colour
 * (look.glow), and a wave of light chases along them (the chase material, src/gfx/paint.js). They are the robot's own
 * lights, like the brain's eyes (src/gfx/eyeglow.js): a program's lights block recolours them, and in the test hall
 * they are dark without power. Paint: main = the bar; metal = rail, collars, end caps, gland and bolts; glow = the lamps.
 */
const LAMPS = [-0.8, -0.4, 0, 0.4, 0.8];   // where the lamps sit along the bar

/** The light bar's fixed shapes: rail, bar, collars, end caps, the glossy strip, gland, bolts. */
function barShapes(paint) {
  const g = new Group();
  g.add(at(roundBox(2.4, 0.14, 0.62, paint.metal, 0.05, 1), 0, 0.07, 0));                // rail
  g.add(at(roundBox(2.16, 0.38, 0.5, paint.main, 0.14, 2), 0, 0.31, 0));                 // bar
  g.add(at(roundBox(1.9, 0.14, 0.06, glass(), 0.03, 1), 0, 0.3, 0.25));                  // glossy strip
  for (const x of LAMPS) g.add(at(cylinder(0.21, 0.1, paint.metal, 12), x, 0.52, 0));   // collars
  for (const s of [1, -1]) g.add(at(roundBox(0.16, 0.46, 0.58, paint.metal, 0.06, 1), s * 1.12, 0.3, 0));   // end caps
  g.add(at(cylinder(0.09, 0.16, paint.metal, 8), 0, 0.26, -0.3, QUARTER, 0, 0));         // cable gland (power in)
  g.add(bolts([[1.0, 0.14, 0.22], [-1.0, 0.14, 0.22], [1.0, 0.14, -0.22], [-1.0, 0.14, -0.22]], paint.metal, 0.07));
  return g;
}

/** The five lamps, in `paint.main` (the bar's build gives the chase light in the robot's light colour as that paint). */
function lampShapes(paint) {
  const g = new Group();
  for (const x of LAMPS) g.add(at(ball(0.17, paint.main, 12), x, 0.56, 0));
  return g;
}

PARTS.add({
  id: 'light-bar', family: 'look', mass: 0.15, power: 'light', level: 1, draw: 0.5,
  paint: { main: 'amethyst', metal: 'steel', stripe: null },
  size: [2.45, 0.75, 0.75],
  sockets: [],
  collider: [{ type: 'box', size: [2.4, 0.6, 0.62], pos: [0, 0.3, 0] }],
  port: [0, 0.26, -0.38], portDir: [0, 0, -1],
  sparkPoint: [0.6, 0.6, 0], smokePoint: [-0.6, 0.6, 0],
  /** The light bar's meshes (no moving pieces); the lamps are the child named 'lightBar', in the chase light. */
  build(look) {
    const g = bakePiece('light-bar', barShapes, look);
    const lamps = bakePiece('light-bar:lamps', lampShapes, { main: chase(look.glow) });
    lamps.name = 'lightBar';                                                             // the robot's own lights (eyeglow.js)
    return g.add(lamps);
  },
});

/*
 * Sápukúlublásari (bubble blower, a gift part): a candy drum of soapy water on a bolted flange with a glowing
 * window, a little fan housing on top and a fat metal wand ring over it with a shimmering film of soap across – it
 * blows soap bubbles out through the ring (along the part's +Y) that drift up, wobble and pop. The bubbles are only a
 * picture (src/gfx/puffs.js): they touch nothing. It blows while it has power. Paint: main = the drum and the fan
 * housing; metal = flange, band, posts, wand ring, gland and bolts.
 */
const WAND = 1.3;                          // the middle of the wand ring, above the socket

/** The bubble blower's shapes: flange, drum with its window, band, fan housing, posts, wand ring with its film, bolts. */
function blowerShapes(paint) {
  const g = new Group();
  g.add(at(roundBox(1.0, 0.12, 1.0, paint.metal, 0.05, 1), 0, 0.06, 0));                 // flange
  g.add(at(roundCylinder(0.46, 0.6, paint.main, 0.14, 20), 0, 0.42, 0));                 // soap drum
  g.add(at(roundCylinder(0.49, 0.1, paint.metal, 0.03, 20), 0, 0.42, 0));                // band
  g.add(at(capsule(0.09, 0.22, glow(0xff7ad9, 2), 8), 0, 0.42, 0.47, 0, 0, QUARTER));    // the window: pink soap glows in it
  g.add(at(roundCylinder(0.3, 0.2, paint.main, 0.06, 16), 0, 0.8, 0));                   // fan housing
  g.add(at(cylinder(0.33, 0.04, glow(CYAN, 3), 16), 0, 0.74, 0));                        // its light ring
  for (const x of [0.34, -0.34]) g.add(rod([x * 0.7, 0.85, 0], [x, WAND, 0], 0.06, paint.metal, 8));   // posts
  g.add(at(tyre(0.5, 0.16, paint.metal, 20), 0, WAND, 0));                               // wand ring
  g.add(at(cylinder(0.33, 0.02, gem('opal'), 16), 0, WAND, 0));                          // the film of soap across it
  g.add(at(cylinder(0.09, 0.16, paint.metal, 8), 0, 0.2, -0.5, QUARTER, 0, 0));          // cable gland (power in)
  g.add(bolts([[0.38, 0.12, 0.38], [-0.38, 0.12, 0.38], [0.38, 0.12, -0.38], [-0.38, 0.12, -0.38]], paint.metal, 0.07));
  return g;
}

PARTS.add({
  id: 'bubbles', family: 'look', mass: 0.2, power: 'tool', level: 1, draw: 0.5,
  paint: { main: 'rose-quartz', metal: 'steel', stripe: null },
  size: [1.05, 1.4, 1.2],
  sockets: [],
  collider: [{ type: 'cylinder', r: 0.5, h: WAND + 0.08, pos: [0, (WAND + 0.08) / 2, 0] }],
  blower: { pos: [0, WAND + 0.15, 0], dir: [0, 1, 0] },
  keepClear: [{ type: 'cylinder', r: 0.6, h: 1.4, pos: [0, WAND + 0.8, 0] }],            // where the bubbles come out
  port: [0, 0.2, -0.58], portDir: [0, 0, -1],
  sparkPoint: [0, 0.8, 0.3], smokePoint: [0, 0.9, -0.3],
  /** The bubble blower's meshes (no moving pieces). */
  build: look => bakePiece('bubbles', blowerShapes, look),
});
