/* ---------------------------------------------------------------
   Chassis family (Undirvagn): ready-made bases with their wheels and
   motors already in place.
   --------------------------------------------------------------- */
import { Group } from 'three/webgpu';
import { at, roundBox, cylinder, roundCylinder, ball, tyre, arch, bolts } from '../gfx/shapes.js';
import { stripes } from '../gfx/stripes.js';
import { rubber, glow } from '../gfx/paint.js';
import { PARTS, linkGroup } from './registry.js';

const QUARTER = Math.PI / 2;

/** A driven wheel link at pos: a fat tyre (radius 1) spinning about X, with its motor inside the chassis. */
const wheel = pos => ({
  pos, axis: [1, 0, 0], joint: 'motor', mass: 0.5,
  collider: [{ type: 'cylinder', r: 1, h: 0.85, rot: [0, 0, QUARTER] }],
});

/**
 * One wheel's meshes, around its axle: black rubber tyre, a candy rim in the main paint, a metal centre cap
 * and four big metal bolts on the outside. side = 1 on the left (+X), -1 on the right.
 */
function wheelMeshes(look, side) {
  const g = new Group();
  g.add(at(tyre(1, 0.85, rubber(), 32), 0, 0, 0, 0, 0, QUARTER));
  g.add(at(cylinder(0.6, 0.78, look.main, 24), 0, 0, 0, 0, 0, QUARTER));
  g.add(at(cylinder(0.28, 0.92, look.metal, 20), 0, 0, 0, 0, 0, QUARTER));
  g.add(bolts([0, 1, 2, 3].map(i => {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    return [side * 0.4, Math.cos(a) * 0.43, Math.sin(a) * 0.43, 'x'];
  }), look.metal, 0.09));
  return g;
}

/*
 * The ready 3-wheeler (Þriggja hjóla bíll): a chunky deck on a metal tray, two driven wheels at the back under
 * rounded mudguards, and a metal ball caster in front that slides (low friction) so the car turns on the spot.
 * Origin = the floor under it. Paint: main = deck, mudguards and wheel rims; metal = tray, bumper, caps, caster
 * and bolts; two warm headlights glow on the front; stripe = over the deck from front to back.
 */
const DECK = { size: [3.4, 0.5, 3.9], bevel: 0.22, run: 'z', face: 'y' };
const CAR3 = {
  wheelL: wheel([2.15, 1, -0.7]),
  wheelR: wheel([-2.15, 1, -0.7]),
};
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
    const g = new Group();
    g.add(at(roundBox(3.1, 0.45, 3.6, look.metal, 0.18, 1), 0, 0.85, 0));            // tray
    g.add(at(roundBox(...DECK.size, look.main, DECK.bevel, 2), 0, 1.25, 0));              // deck
    g.add(at(roundBox(2.4, 0.36, 0.34, look.metal, 0.15, 1), 0, 0.9, 1.83));         // front bumper
    for (const side of [1, -1]) g.add(at(arch(1.08, 1.28, 0.95, look.main, 12), side * 2.15, 1, -0.7));
    for (const x of [1.1, -1.1]) g.add(at(cylinder(0.2, 0.1, glow(0xfff0c8, 4), 16), x, 1.25, 1.96, QUARTER, 0, 0));   // headlights
    g.add(at(roundCylinder(0.36, 0.42, look.metal, 0.1, 20), 0, 0.72, 1.35));                  // caster housing and ball
    g.add(at(ball(0.42, look.metal, 16), 0, 0.42, 1.35));
    g.add(bolts([[1.4, 1.5, 1.68], [-1.4, 1.5, 1.68], [1.4, 1.5, -1.68], [-1.4, 1.5, -1.68]], look.metal, 0.13));
    if (look.stripe) g.add(at(stripes(look.pattern, look.stripe, DECK), 0, 1.25, 0));
    for (const [name, side] of [['wheelL', 1], ['wheelR', -1]]) g.add(linkGroup(name, CAR3[name]).add(wheelMeshes(look, side)));
    return g;
  },
});
