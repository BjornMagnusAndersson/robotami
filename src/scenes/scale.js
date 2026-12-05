// @ts-check
/* ---------------------------------------------------------------
   The scale (Vogin) in the test hall – our own chunky lab prop: a low
   steel platform with a candy-blue rim and a dark rubber top with
   chrome strips, and beside its front corner a big round dial on a
   gunmetal post, turned a little towards the camera: dark glass, a
   tick every 10 (gold ones every 50), a gold arc filling up to the
   reading and a ruby needle; its post is solid (src/sim/scale.js).
   The robot stands on the platform; the
   needle swings as the world changes (the Moon: far down).
   The sums are src/sim/scale.js (what the plate holds up, evened out
   by the weigher); this file only shows the reading the test drive
   gives it. Few pieces, shared materials, one shader for the dial.
   Drawing only.
   --------------------------------------------------------------- */
import { CircleGeometry, Group, Mesh, MeshStandardNodeMaterial, Vector3 } from 'three/webgpu';
import { uniform, uv, float, step, length, atan, mix, max, color } from 'three/tsl';
import { roundBox, roundCylinder, cylinder, at } from '../gfx/shapes.js';
import { gem, metal, rubber } from '../gfx/paint.js';
import { CYAN, AMBER } from '../gfx/holo.js';
import { ink, toLine } from '../gfx/lines.js';
import { POST } from '../sim/scale.js';

export const DIAL = { full: 100, sweep: 270, r: 1.6, turn: 0.15, ease: 4 };   // the dial: reads to `full`; its arc (degrees); radius, turn towards the camera, how fast the needle follows (per second); its height is POST.up
const RAD = Math.PI / 180;
const STRIPS = 4;                                 // chrome strips across the rubber top

let face = null;                                  // the dial's face material and its uniform: made once for the whole game

/**
 * The dial's face (a disc, picture coordinates 0–1): dark glass, its arc from bottom left round over the top to bottom
 * right (DIAL.sweep degrees) with a tick every 10 and a longer gold one every 50, a gold arc filled up to the reading
 * (`shown`, 0 – 1 of the sweep).
 */
function faceOnce() {
  if (face) return face;
  const shown = uniform(0);
  const c = uv().sub(0.5).mul(2), r = length(c);
  const half = (DIAL.sweep / 2) * RAD;
  const a = atan(c.x, c.y).add(half);                                         // 0 at the arc's start (bottom left), growing clockwise
  const span = step(-0.02, a).mul(step(a, DIAL.sweep * RAD + 0.02));
  const tick = (DIAL.sweep * RAD) / 10, edge = toLine(a, tick).mul(r), major = toLine(a, tick * 5).mul(r);
  const ticks = ink(edge, 0.025).mul(step(0.74, r)).mul(step(r, 0.9)).mul(span);
  const bigs = ink(major, 0.04).mul(step(0.62, r)).mul(step(r, 0.93)).mul(span);
  const arc = step(0.5, r).mul(step(r, 0.6)).mul(step(0, a)).mul(step(a, shown.mul(DIAL.sweep * RAD)));
  const m = new MeshStandardNodeMaterial({ metalness: 0, roughness: 0.12 });
  m.colorNode = mix(color(0x0a1422), color(0x16304a), step(0.97, r));
  m.emissiveNode = color(AMBER).mul(arc.mul(2.6).add(bigs.mul(2.2))).add(color(CYAN).mul(ticks.mul(1.4)))
    .add(color(CYAN).mul(max(float(0), float(1).sub(r)).mul(0.08)));
  face = { material: m, shown };
  return face;
}

/**
 * The scale's looks for the hall (LAYOUT.scale: at, size, high, dial – src/scenes/hall.js), hidden until shown.
 * Returns { group, meshes, show(on), read(value) – the reading to show (the needle swings there), frame(dt), spot(out)
 * – the dial's middle in the world (where Hannes points) }. Its sizes are DIAL's – the post's (src/sim/scale.js) too.
 * @param {{ at: number[], size: number[], high: number, dial: number[] }} scale
 */
export function createScaleLooks(scale) {
  const { at: [x, z], size: [w, d], high, dial: [dx, dz] } = scale, F = faceOnce();
  const group = new Group();
  // the platform: a steel slab with a candy-blue rim, a rubber top and chrome strips
  group.add(at(roundBox(w, high, d, gem('sapphire'), 0.1, 2), x, high / 2, z));
  group.add(at(roundBox(w - 0.5, 0.04, d - 0.5, rubber(0x1b2026), 0.02, 1), x, high + 0.01, z));
  for (let i = 0; i < STRIPS; i++) group.add(at(roundBox(w - 1, 0.03, 0.1, metal('chrome'), 0.015, 1), x, high + 0.04, z - d / 2 + 1 + (i * (d - 2)) / (STRIPS - 1)));
  // the dial on its post, turned towards the camera's side
  const head = new Group(), needle = new Group();
  head.position.set(dx, POST.up, dz);
  head.rotation.y = DIAL.turn;
  head.add(at(roundCylinder(DIAL.r + 0.18, 0.34, metal('gunmetal'), 0.08, 40), 0, 0, -0.17, Math.PI / 2));
  head.add(at(cylinder(DIAL.r + 0.06, 0.08, metal('chrome'), 40), 0, 0, 0.02, Math.PI / 2));
  const disc = new Mesh(new CircleGeometry(DIAL.r, 64), F.material);
  disc.position.z = 0.07;
  head.add(disc);
  needle.add(at(roundBox(0.1, DIAL.r * 0.85, 0.04, gem('ruby'), 0.03, 1), 0, DIAL.r * 0.42, 0.12));
  needle.add(at(roundCylinder(0.18, 0.1, metal('chrome'), 0.03, 20), 0, 0, 0.14, Math.PI / 2));
  head.add(needle);
  group.add(head);
  group.add(at(roundBox(POST.w, POST.up, POST.w, metal('gunmetal'), 0.1, 1), dx, POST.up / 2, dz - POST.back));
  group.add(at(roundBox(POST.foot, 0.2, POST.foot, metal('gunmetal'), 0.08, 1), dx, 0.1, dz - POST.back));
  group.visible = false;
  const meshes = [];
  group.traverse(o => { if (/** @type {any} */ (o).isMesh) meshes.push(o); });
  let want = 0, shown = 0;                        // the reading to show, and what the needle shows now (0 – 1 of the dial)

  return {
    group,
    meshes,
    /** Show the scale (it is out) or hide it. @param {boolean} on */
    show(on) { group.visible = on; },
    /** The reading to show (the needle swings there; past the dial's end it stops at the end). @param {number} value */
    read(value) { want = Math.min(1, Math.max(0, value / DIAL.full)); },
    /** Every drawn frame: the needle and the gold arc ease towards the reading. @param {number} dt */
    frame(dt) {
      shown += (want - shown) * Math.min(1, dt * DIAL.ease);
      needle.rotation.z = (DIAL.sweep / 2 - shown * DIAL.sweep) * RAD;
      F.shown.value = shown;
    },
    /** The dial's middle in the world, written into `out` (where Hannes points at the scale). @param {Vector3} out */
    spot(out) { return out.set(0, 0, 0).applyMatrix4(disc.matrixWorld); },
  };
}
