// @ts-check
/* ---------------------------------------------------------------
   The chosen servo's glow in the test hall (D-062): when a robot has
   more than one servo-type part, the one the arm buttons move wears a
   breathing ring of light round its turning disk, in its own colour
   (servoColor in src/gfx/paint.js: the same colour as its number in
   the picker). The ring rides on the disk's body, so it goes wherever
   the robot goes. One material for every ring (the colour is in the
   ring's vertices), so a new colour needs no new shader.
   --------------------------------------------------------------- */
import { Color, Float32BufferAttribute, Mesh, MeshStandardNodeMaterial, Quaternion, TorusGeometry, Vector3 } from 'three/webgpu';
import { attribute } from 'three/tsl';
import { servoColor } from './paint.js';
import { motionTime } from './motion.js';

const RING = { margin: 0.25, tube: 0.1, least: 0.5, most: 2.2 };   // units: how far outside the disk, how thick, smallest, biggest
let material = null;

/** The rings' glow: their vertex colour, breathing brighter and dimmer about every 1.5 seconds (steady with calm motion). */
function ringGlow() {
  if (material) return material;
  material = new MeshStandardNodeMaterial({ color: 0x000000, roughness: 0.4 });
  material.emissiveNode = attribute('color', 'vec3').mul(motionTime.mul(4).sin().mul(1.5).add(4));
  return material;
}

/**
 * Put a hidden ring round each servo `servos` (the arm joints of src/sim/limbs.js, in number order) of built robot
 * `built`. Returns { rings, show(i) }: rings = the ring meshes (made ready on the GPU with the hall), show(i) lights
 * ring i alone (−1: none).
 * @param {Built} built
 * @param {{ key: string }[]} servos
 */
export function createServoGlow(built, servos) {
  const rings = servos.map(({ key }, i) => {
    const body = built.bodies.find(b => b.key === key), axis = body.joint.axis.clone().normalize();
    // the disk: the first shape of the moving piece (its own link's, before anything screwed onto it)
    const disk = body.colliders[0], centre = new Vector3().setFromMatrixPosition(disk.matrix);
    const width = disk.type === 'box' ? Math.max(...disk.size) / 2 : disk.r;
    const radius = Math.min(RING.most, Math.max(RING.least, width + RING.margin));
    const shape = new TorusGeometry(radius, RING.tube, 10, 56);
    const rgb = new Color(servoColor(i + 1)).toArray();                // (in the renderer's working colours, like an emissive)
    shape.setAttribute('color', new Float32BufferAttribute(Array.from({ length: shape.attributes.position.count }, () => rgb).flat(), 3));
    const ring = new Mesh(shape, ringGlow());
    ring.position.copy(axis).multiplyScalar(centre.dot(axis));          // at the disk's height along its axis
    ring.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), axis));
    ring.castShadow = ring.receiveShadow = false;
    ring.raycast = () => {};
    ring.userData.own = true;                                           // freed with the robot (disposeRobot)
    ring.visible = false;
    body.node.add(ring);
    return ring;
  });
  return {
    rings,
    /** Light ring i alone (−1 or none: every ring dark). @param {number} i */
    show(i) { rings.forEach((ring, k) => { ring.visible = k === i; }); },
  };
}

