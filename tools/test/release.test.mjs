/* Unit test for release() (src/gfx/shapes.js): everything that is drawn under an object is reported gone to the
   renderer, which frees the drawing data it kept for it (a leak of about 1 MB per repaint before this existed; the
   smoke test measures the real memory in Chrome). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, Mesh, InstancedMesh, Points, BoxGeometry, MeshBasicMaterial } from 'three/webgpu';
import { release, roundBox, bolts } from '../../src/gfx/shapes.js';

test('release tells the renderer about every drawn thing, and keeps the shared geometry and material', () => {
  const material = new MeshBasicMaterial(), geometry = new BoxGeometry();
  const inner = new Group(), root = new Group(), gone = [];
  const things = [new Mesh(geometry, material), new InstancedMesh(geometry, material, 3), new Points(geometry, material), roundBox(1, 1, 1, material), bolts([[0, 0, 0, 'x']], material)];
  inner.add(things[1], things[2]);
  root.add(things[0], inner, things[3], things[4]);
  for (const o of [root, inner, ...things]) o.addEventListener('dispose', () => gone.push(o));
  let shared = 0;
  for (const s of [material, geometry, things[3].geometry]) s.addEventListener('dispose', () => shared++);
  release(root);
  assert.deepEqual(new Set(gone), new Set(things), 'each mesh, instanced mesh and point cloud once – groups are not drawn');
  assert.equal(gone.length, things.length);
  assert.equal(shared, 0, 'shared geometries and materials stay');
});
