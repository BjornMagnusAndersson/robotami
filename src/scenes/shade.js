// @ts-check
/* ---------------------------------------------------------------
   The shade (Skugginn) in the test hall – only in the solar cell's
   lesson (LEARNING 66): a big dark sail stretched between four slim
   gunmetal posts with gold caps, sagging a little in the middle, see-
   through enough that the camera behind the robot still sees it
   crawl underneath; and on the floor under it a dark pool of shade
   with soft edges and a thin cyan hologram line round it (where the
   light stops). The sums are src/sim/shade.js (no light under the
   sail); its posts are solid while it is out (LAYOUT.shade.statics,
   src/scenes/testdrive.js). Few pieces, shared materials, one shader
   for the floor. Drawing only.
   --------------------------------------------------------------- */
import { Group, Mesh, MeshStandardNodeMaterial, PlaneGeometry, DoubleSide, Vector3 } from 'three/webgpu';
import { uv, min, smoothstep, color, float } from 'three/tsl';
import { roundCylinder, roundBox, at } from '../gfx/shapes.js';
import { metal } from '../gfx/paint.js';
import { CYAN } from '../gfx/holo.js';

const SAIL = { sag: 0.7, below: 0.5, rows: 12, opacity: 0.62 };   // the sail: how far its middle hangs down, how far under the posts' tops its corners sit, its mesh rows, how see-through
const POOL = { dark: 0.7, soft: 0.08, line: 0.012 };                // the floor's shade: how dark, how soft its edges (of its size), the cyan edge line's width

let looks = null;                                   // the sail's and the pool's materials: made once for the whole game

/** The sail's cloth (deep navy, a little sheen, both sides) and the floor's pool of shade (see the top): made once. */
function looksOnce() {
  if (looks) return looks;
  const sail = new MeshStandardNodeMaterial({ color: 0x18264a, roughness: 0.55, metalness: 0.05, side: DoubleSide, transparent: true, opacity: SAIL.opacity, depthWrite: false });
  const pool = new MeshStandardNodeMaterial({ roughness: 0.9, metalness: 0, transparent: true, depthWrite: false });
  const p = uv(), edge = min(min(p.x, float(1).sub(p.x)), min(p.y, float(1).sub(p.y)));   // 0 at the pool's edge, ½ in its middle
  pool.colorNode = color(0x070b18);
  pool.opacityNode = smoothstep(0, POOL.soft, edge).mul(POOL.dark);
  pool.emissiveNode = color(CYAN).mul(smoothstep(POOL.line, 0, edge).mul(1.6));
  looks = { sail, pool };
  return looks;
}

/**
 * A sail of `w` × `d` units, its corners at height 0 and its middle hanging SAIL.sag lower (a soft dip, flat along its
 * edges' middles: the cloth pulled tight between the posts).
 */
function sailGeometry(w, d) {
  const g = new PlaneGeometry(w, d, SAIL.rows, SAIL.rows).rotateX(-Math.PI / 2), pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) / (w / 2), v = pos.getZ(i) / (d / 2);
    pos.setY(i, -SAIL.sag * (1 - u * u) * (1 - v * v));
  }
  g.computeVertexNormals();
  return g;
}

/**
 * The shade's looks for the hall (LAYOUT.shade: x and z from … to, posts, high – src/scenes/hall.js), hidden until
 * shown. Returns { group, meshes, show(on), spot(out) – the middle of the dark floor (where Hannes points) }.
 * @param {{ x: number[], z: number[], posts: number[][], high: number }} shade
 */
export function createShadeLooks(shade) {
  const L = looksOnce(), group = new Group();
  const [x0, x1] = shade.x, [z0, z1] = shade.z, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  // the posts: slim gunmetal poles on round feet, gold caps where the sail is tied
  for (const [x, z] of shade.posts) {
    group.add(at(roundCylinder(0.22, shade.high, metal('gunmetal'), 0.06, 16), x, shade.high / 2, z));
    group.add(at(roundCylinder(0.55, 0.18, metal('gunmetal'), 0.06, 24), x, 0.09, z));
    group.add(at(roundCylinder(0.34, 0.3, metal('gold'), 0.08, 20), x, shade.high + 0.1, z));
  }
  // the sail from post to post, a little under their tops, with a gunmetal hem along its long sides
  const [px0, px1] = [Math.min(...shade.posts.map(p => p[0])), Math.max(...shade.posts.map(p => p[0]))];
  const [pz0, pz1] = [Math.min(...shade.posts.map(p => p[1])), Math.max(...shade.posts.map(p => p[1]))];
  const top = shade.high - SAIL.below, w = px1 - px0, d = pz1 - pz0;
  const sail = new Mesh(sailGeometry(w, d), L.sail);
  sail.position.set((px0 + px1) / 2, top, (pz0 + pz1) / 2);
  sail.castShadow = false;                          // (the sun is low and to one side: its shadow would land off the dark floor)
  group.add(sail);
  for (const z of [pz0, pz1]) group.add(at(roundBox(w, 0.12, 0.12, metal('gunmetal'), 0.04, 1), (px0 + px1) / 2, top, z));
  // the pool of shade on the floor, exactly where the light stops (src/sim/shade.js)
  const pool = new Mesh(new PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), L.pool);
  pool.position.set(cx, 0.02, cz);
  pool.renderOrder = 1;
  group.add(pool);
  group.visible = false;
  const meshes = [];
  group.traverse(o => { if (/** @type {any} */ (o).isMesh) meshes.push(o); });
  return {
    group,
    meshes,
    /** Show the shade (it is out) or hide it. @param {boolean} on */
    show(on) { group.visible = on; },
    /** The middle of the dark floor, written into `out` (where Hannes points at the shade). @param {Vector3} out */
    spot: out => out.set(cx, 0.3, cz),
  };
}
