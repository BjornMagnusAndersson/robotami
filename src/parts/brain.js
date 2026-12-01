/* ---------------------------------------------------------------
   Brain family (Heili): one per robot. It numbers the parts, has a
   built-in tilt sensor and runs the programs. It talks to the other
   parts wirelessly, so it needs no power wire.
   --------------------------------------------------------------- */
import { Group } from 'three/webgpu';
import { at, roundBox, cylinder, roundCylinder, capsule, ball, rod, bolts } from '../gfx/shapes.js';
import { stripes } from '../gfx/stripes.js';
import { glow, glass } from '../gfx/paint.js';
import { PARTS } from './registry.js';

const QUARTER = Math.PI / 2;
const CYAN = 0x3fd8ff;                     // the glow of eyes and power (the HUD's cyan)

/*
 * Heili: a chunky round head on a metal turret ring with a glowing core ring under it, a glossy black visor with
 * two glowing eyes, a metal mouth grille, ear disks (the side sockets: a servo on an ear makes a shoulder) and an
 * antenna with a glowing tip. Paint: main = the head; metal = turret ring, ears, grille, antenna and bolts;
 * stripe = over the head from the chin to the back.
 */
const HEAD = { size: [2.6, 2.1, 2.3], bevel: 0.45, run: 'z', face: 'y' };
PARTS.add({
  id: 'brain', family: 'brain', mass: 0.8, power: 'none',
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
  /** The brain's meshes (no moving pieces). */
  build(look) {
    const g = new Group(), eye = glow(CYAN, 8), core = glow(CYAN, 3);
    g.add(at(roundCylinder(0.95, 0.26, look.metal, 0.08), 0, 0.13, 0));                  // turret ring
    const ring = at(cylinder(1.0, 0.1, core, 32), 0, 0.3, 0);                       // glowing core ring
    ring.name = 'coreRing';                                                         // a place may change the colour of the lights
    g.add(ring);
    g.add(at(roundBox(...HEAD.size, look.main, HEAD.bevel, 3), 0, 1.4, 0));             // head
    g.add(at(roundBox(2.1, 1.0, 0.3, glass(), 0.14, 2), 0, 1.62, 1.08));           // visor
    // the eyes sit in a group centred on them (named 'eyes'), so a place can blink them by squashing it in place
    const eyes = at(new Group(), 0, 1.62, 1.2);
    eyes.name = 'eyes';
    for (const x of [-0.47, 0.47]) eyes.add(at(capsule(0.15, 0.34, eye, 12), x, 0, 0, 0, 0, QUARTER));
    g.add(eyes);
    g.add(at(roundBox(1.0, 0.24, 0.12, look.metal, 0.06, 1), 0, 0.88, 1.17));      // mouth grille
    for (const side of [1, -1]) g.add(at(roundCylinder(0.52, 0.24, look.metal, 0.08, 24), side * 1.42, 1.45, 0, 0, 0, QUARTER));
    g.add(bolts([
      ...[1, -1].flatMap(side => [0, 1, 2, 3].map(i => {                         // four on each ear
        const a = (i / 4) * Math.PI * 2;
        return [side * 1.54, 1.45 + Math.cos(a) * 0.32, Math.sin(a) * 0.32, 'x'];
      })),
      [0.72, 0.88, 1.2, 'z'], [-0.72, 0.88, 1.2, 'z'], [0.7, 1.9, -1.15, 'z'], [-0.7, 1.9, -1.15, 'z'],
    ], look.metal, 0.1));
    g.add(at(cylinder(0.17, 0.16, look.metal, 16), 0.72, 2.45, -0.55));             // antenna
    g.add(rod([0.72, 2.45, -0.55], [0.9, 3.35, -0.55], 0.06, look.metal));
    const tip = at(ball(0.17, core, 12), 0.91, 3.42, -0.55);
    tip.name = 'antennaTip';                                                        // a place may make it pulse
    g.add(tip);
    if (look.stripe) g.add(at(stripes(look.pattern, look.stripe, HEAD), 0, 1.4, 0));
    return g;
  },
});
