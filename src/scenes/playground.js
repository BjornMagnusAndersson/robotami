// @ts-check
/* ---------------------------------------------------------------
   The test hall's playground, as pictures (where things are and how
   they behave: LAYOUT.playground in src/scenes/hall.js; the seesaw's
   plank moves, so it is drawn with the toys, src/scenes/hall-toys.js):
   - the seesaw's stand: a steel block under the plank's middle and a
     chunky post either side holding the axle, its hub glowing gold;
   - the ice strip: pale blue, glassy and glossy, frosted with fine
     scratches, a glint here and there and a frosty white rim;
   - the rubber mat: dark rubber covered in round studs (as playground
     mats are), a safety-orange border.
   Nothing here moves: everything is baked into a few meshes, one per
   material (cheap on the old iPad).
   --------------------------------------------------------------- */
import { Group, MeshPhysicalNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import { positionWorld, float, vec2, vec3, abs, mix, smoothstep, fract, color, max, min, sin, dot, mx_fractal_noise_float } from 'three/tsl';
import { roundBox, roundCylinder, at, merged } from '../gfx/shapes.js';
import { metal, glow, gem, GLOWS } from '../gfx/paint.js';

/**
 * The ice's paint, for a strip from x0 to x1 and z0 to z1: glassy ice blue, deeper in long streaks, thin white cracks,
 * rare glints, a faint cold glow from inside and a frosty white rim round its edge.
 * @param {number[]} x
 * @param {number[]} z
 */
function iceMaterial([x0, x1], [z0, z1]) {
  const p = positionWorld.xz;
  const streaks = mx_fractal_noise_float(vec3(p.x.mul(0.25), p.y.mul(0.08), 1), 3).mul(0.5).add(0.5);
  const cracks = smoothstep(0.035, 0.01, abs(mx_fractal_noise_float(vec3(p.mul(0.45), 2), 2)));
  const glint = smoothstep(0.995, 1, fract(sin(dot(p.mul(9).floor(), vec2(12.9898, 78.233))).mul(43758.5453)));
  const edge = min(min(p.x.sub(x0), float(x1).sub(p.x)), min(p.y.sub(z0), float(z1).sub(p.y)));
  const rim = smoothstep(0.4, 0.08, edge);
  const m = new MeshPhysicalNodeMaterial({ metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02 });
  m.colorNode = mix(mix(color(0x2f8fd0), color(0x8fd8fa), streaks), color(0xf2fbff), max(rim.mul(0.9), cracks.mul(0.75)));
  m.roughnessNode = mix(float(0.04), float(0.4), max(cracks, rim));
  m.emissiveNode = color(0x5fd0ff).mul(streaks.mul(0.18).add(glint.mul(3)).add(rim.mul(0.3)));
  return m;
}

/**
 * The rubber mat's paint, for a strip from x0 to x1 and z0 to z1: dark rubber with round studs in rows (a little lighter
 * and shinier on top) and a safety-orange border.
 * @param {number[]} x
 * @param {number[]} z
 */
function rubberMaterial([x0, x1], [z0, z1]) {
  const p = positionWorld.xz, cell = 0.7;
  const q = abs(fract(p.div(cell)).sub(0.5)).mul(cell);
  const stud = smoothstep(0.2, 0.16, q.length());
  const edge = min(min(p.x.sub(x0), float(x1).sub(p.x)), min(p.y.sub(z0), float(z1).sub(p.y)));
  const border = smoothstep(0.32, 0.28, edge);
  const m = new MeshStandardNodeMaterial({ metalness: 0 });
  m.colorNode = mix(mix(color(0x1c1f23), color(0x30353b), stud), color(0xff7a1a), border);
  m.roughnessNode = mix(float(0.9), float(0.6), max(stud, border));
  return m;
}

/**
 * The seesaw's stand (seesaw = LAYOUT.playground.seesaw: its middle, size and how high it turns): a gunmetal block on a
 * gold-edged steel foot under the plank's middle, and at each side of the plank the axle's hub – a sapphire cap with a
 * glowing gold ring – where the plank turns.
 * @param {{ at: number[], width: number, thick: number, high: number }} seesaw
 */
function stand({ at: [x, z], width, thick, high }) {
  const g = new Group(), h = high - thick / 2 - 0.1;
  g.add(at(roundBox(0.7, h, width - 0.8, metal('gunmetal'), 0.12, 2), x, h / 2, z));
  g.add(at(roundBox(1.8, 0.14, width - 0.4, metal('steel'), 0.06, 2), x, 0.07, z));
  g.add(at(roundBox(1.9, 0.05, width - 0.3, glow(GLOWS.gold, 3), 0.02, 2), x, 0.02, z));
  for (const s of [-1, 1]) {
    g.add(at(roundCylinder(0.3, 0.16, gem('sapphire'), 0.05), x, high, z + s * (width / 2 + 0.08), Math.PI / 2, 0, 0));
    g.add(at(roundCylinder(0.34, 0.05, glow(GLOWS.gold, 4), 0.02), x, high, z + s * (width / 2 + 0.01), Math.PI / 2, 0, 0));
  }
  return g;
}

/**
 * Floor strips as slabs (strips [{ kind, x, z }], high – how high they stand), in a Group not yet baked.
 * @param {{ kind: string, x: number[], z: number[] }[]} strips
 * @param {number} high
 */
function slabs(strips, high) {
  const g = new Group();
  for (const { kind, x, z } of strips) {
    const paint = kind === 'ice' ? iceMaterial(x, z) : rubberMaterial(x, z);
    const slab = roundBox(x[1] - x[0], high + 0.02, z[1] - z[0], paint, high / 2, 2);
    slab.receiveShadow = true;
    g.add(at(slab, (x[0] + x[1]) / 2, (high - 0.02) / 2, (z[0] + z[1]) / 2));
  }
  return g;
}

/**
 * The playground's still pictures: the seesaw's stand and the floor strips (playground = LAYOUT.playground: seesaw,
 * strips [{ kind, x, z }], high – how high the strips stand). Returns a Group, baked into a few meshes.
 * @param {{ seesaw: any, strips: { kind: string, x: number[], z: number[] }[], high: number }} playground
 */
export function createPlaygroundLooks({ seesaw, strips, high }) {
  return merged(new Group().add(stand(seesaw), slabs(strips, high)));
}

/**
 * Only floor strips, baked (LAYOUT.gripLane: the ice laid over the braking straight in the grip lesson).
 * @param {{ strips: { kind: string, x: number[], z: number[] }[], high: number }} lane
 */
export const createStripLooks = ({ strips, high }) => merged(slabs(strips, high));
