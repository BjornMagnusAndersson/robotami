/* ---------------------------------------------------------------
   Mover family (Hreyfing): motors, wheels, servo disks, joints.
   --------------------------------------------------------------- */
import { Group } from 'three/webgpu';
import { at, box, roundBox, cylinder, roundCylinder, piston, bolts } from '../gfx/shapes.js';
import { bakePiece } from '../gfx/merge.js';
import { stripes } from '../gfx/stripes.js';
import { glow, metal } from '../gfx/paint.js';
import { PARTS, linkGroup } from './registry.js';

const QUARTER = Math.PI / 2;
const CYAN = 0x3fd8ff;                     // power glows cyan (the HUD's cyan)

/*
 * Servó (servo with a turning disk), an actuator: an armoured servo body on a bolted metal flange, cooling fins on
 * one side, two pistons on the back and a glowing cyan bearing under a metal disk that turns to an angle (±90°)
 * and holds it. The disk has a gold face with a candy cap, and a chunky horn sticks out of it: a part on the horn
 * socket swings round as the disk turns (an arm on a servo on the robot's side lifts up and down), a part on the
 * disk socket spins on the spot. Paint: main = body, disk cap and the plate on the horn; metal = flange, fins,
 * pistons, disk, horn and bolts; stripe = up the front and back of the body (bands go round it).
 */
const BODY = { size: [1.15, 0.86, 1.15], bevel: 0.22, run: 'y', face: 'z', loop: true };

/** The servo body's fixed shapes. */
function bodyShapes(paint) {
  const g = new Group();
  g.add(at(roundBox(1.6, 0.14, 0.9, paint.metal, 0.06, 1), 0, 0.07, 0));                // flange
  g.add(at(roundBox(...BODY.size, paint.main, BODY.bevel, 2), 0, 0.55, 0));              // body
  for (const y of [0.35, 0.52, 0.69]) g.add(at(box(0.16, 0.07, 0.86, paint.metal), 0.64, y, 0));    // cooling fins
  for (const x of [0.3, -0.3]) g.add(piston([x, 0.14, -0.62], [x, 0.92, -0.62], 0.07, paint.metal, metal('chrome')));
  g.add(at(cylinder(0.5, 0.04, glow(CYAN, 3), 20), 0, 1.0, 0));                         // glowing bearing
  g.add(at(cylinder(0.14, 0.22, paint.metal, 12), -0.64, 0.5, 0, 0, 0, QUARTER));       // cable gland (power in), on the side
  g.add(bolts([[0.66, 0.14, 0.26], [-0.66, 0.14, 0.26], [0.66, 0.14, -0.26], [-0.66, 0.14, -0.26]], paint.metal, 0.1));
  return g;
}

/** The turning disk's shapes, round its pivot: disk, gold face, candy cap, horn with a candy plate, bolts. */
function diskShapes(paint) {
  const g = new Group();
  g.add(at(roundCylinder(0.6, 0.26, paint.metal, 0.08, 16), 0, 0.15, 0));
  g.add(at(cylinder(0.46, 0.02, metal('gold'), 16), 0, 0.285, 0));                      // gold face
  g.add(at(cylinder(0.2, 0.03, paint.main, 16), 0, 0.29, 0));                           // centre cap
  g.add(at(roundBox(0.62, 0.26, 1.05, paint.metal, 0.12, 1), 0, 0.15, 0.53));           // horn
  g.add(at(box(0.46, 0.05, 0.5, paint.main), 0, 0.29, 0.72));                           // the plate on the horn
  g.add(bolts([[0.36, 0.28, -0.2], [-0.36, 0.28, -0.2], [0, 0.28, -0.4]], paint.metal, 0.08));
  return g;
}

const SERVO = {
  disk: {
    pos: [0, 1, 0], axis: [0, 1, 0], joint: 'servo', mass: 0.12, limits: [-QUARTER, QUARTER],
    collider: [{ type: 'cylinder', r: 0.6, h: 0.26, pos: [0, 0.15, 0] }, { type: 'box', size: [0.62, 0.26, 1.05], pos: [0, 0.15, 0.53] }],
  },
};
PARTS.add({
  id: 'servo-disk', family: 'mover', mass: 0.35, power: 'servo', level: 1, draw: 1,
  paint: { main: 'onyx', metal: 'steel', stripe: null },
  stripeZones: ['band'],
  size: [1.6, 1.35, 2.2],
  sockets: [
    { id: 'disk', pos: [0, 1.3, 0], normal: [0, 1, 0], size: 's', link: 'disk' },
    { id: 'horn', pos: [0, 1.15, 1.055], normal: [0, 0, 1], size: 's', link: 'disk' },
  ],
  collider: [{ type: 'box', size: [1.15, 0.98, 1.15], pos: [0, 0.49, 0] }, { type: 'box', size: [1.6, 0.14, 0.9], pos: [0, 0.07, 0] }],
  links: SERVO,
  port: [-0.75, 0.5, 0], portDir: [-1, 0, 0],
  sparkPoint: [0, 0.9, 0.5], smokePoint: [0, 1.1, -0.4],
  /** The servo's meshes; the disk and horn go in the child named 'disk'. */
  build(look) {
    const g = bakePiece('servo-disk', bodyShapes, look);
    if (look.stripe) g.add(at(stripes(look.pattern, look.stripe, BODY), 0, 0.55, 0));
    g.add(linkGroup('disk', SERVO.disk).add(bakePiece('servo-disk:disk', diskShapes, look)));
    return g;
  },
});
