/* ---------------------------------------------------------------
   Mover family (Hreyfing): motors, wheels, servo disks, joints.
   --------------------------------------------------------------- */
import { Group } from 'three/webgpu';
import { at, roundBox, cylinder, roundCylinder, bolts } from '../gfx/shapes.js';
import { stripes } from '../gfx/stripes.js';
import { PARTS, linkGroup } from './registry.js';

const QUARTER = Math.PI / 2;

/*
 * Servó (servo with a turning disk): a fat servo body on a bolted metal flange; on top a metal disk that turns to
 * an angle (±90°) and holds it. A chunky horn sticks out of the disk: a part on the horn socket swings round as
 * the disk turns (an arm on a servo on the robot's side lifts up and down), a part on the disk socket spins on
 * the spot. Paint: main = the body and the disk's centre cap; metal = flange, disk, horn and bolts;
 * stripe = up the front and back of the body (bands go round it).
 */
const BODY = { size: [1.15, 0.86, 1.15], bevel: 0.28, run: 'y', face: 'z', loop: true };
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
    const g = new Group();
    g.add(at(roundBox(1.6, 0.14, 0.9, look.metal, 0.06, 1), 0, 0.07, 0));            // flange
    g.add(at(roundBox(...BODY.size, look.main, BODY.bevel, 2), 0, 0.55, 0));            // body
    if (look.stripe) g.add(at(stripes(look.pattern, look.stripe, BODY), 0, 0.55, 0));
    g.add(at(cylinder(0.4, 0.08, look.metal, 24), 0, 0.99, 0));                       // bearing under the disk
    g.add(at(cylinder(0.14, 0.22, look.metal, 12), -0.64, 0.5, 0, 0, 0, QUARTER));    // cable gland (power in), on the side
    g.add(bolts([[0.66, 0.14, 0.26], [-0.66, 0.14, 0.26], [0.66, 0.14, -0.26], [-0.66, 0.14, -0.26]], look.metal, 0.1));
    const disk = linkGroup('disk', SERVO.disk);
    disk.add(at(roundCylinder(0.6, 0.26, look.metal, 0.08, 24), 0, 0.15, 0));
    disk.add(at(roundBox(0.62, 0.26, 1.05, look.metal, 0.12, 2), 0, 0.15, 0.53));      // horn
    disk.add(at(cylinder(0.2, 0.03, look.main, 20), 0, 0.29, 0));                      // centre cap
    disk.add(bolts([[0.38, 0.28, 0], [-0.38, 0.28, 0], [0, 0.28, -0.38], [0, 0.28, 0.8]], look.metal, 0.09));
    g.add(disk);
    return g;
  },
});
