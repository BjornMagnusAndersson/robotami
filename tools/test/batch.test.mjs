/* Unit tests for drawing a built robot in few draw calls (src/parts/build.js, bakeSkinned in src/gfx/merge.js): one
   skinned mesh per material with every piece as a bone, the robot's lights apart, the pieces' own meshes hidden but
   still found by a finger, and a hidden piece folding its shapes away (the assembly show). Run: npm test. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Raycaster, Vector3 } from 'three/webgpu';
import '../../src/parts/index.js';
import { starterRobot } from '../../src/parts/starter.js';
import { buildRobot } from '../../src/parts/build.js';
import { partOf } from '../../src/workshop/select.js';
import { LIGHTS } from '../../src/gfx/eyeglow.js';

/** The meshes that are drawn (visible, with every parent visible). */
function drawn(root) {
  const out = [];
  const walk = o => { if (!o.visible) return; if (o.isMesh) out.push(o); o.children.forEach(walk); };
  walk(root);
  return out;
}

test('the starter robot is drawn by one skinned mesh per material plus its lights', () => {
  const built = buildRobot(starterRobot(), () => {});
  const meshes = drawn(built.group), lights = meshes.filter(m => !m.isSkinnedMesh);
  assert.equal(new Set(built.batches.map(b => b.material)).size, built.batches.length, 'one batch per material');
  assert.ok(built.batches.every(b => meshes.includes(b)), 'the batches are drawn');
  assert.ok(lights.length > 0 && lights.every(m => LIGHTS.some(name => m.name === name || m.parent.name === name)), 'besides them only the lights');
  assert.ok(meshes.length <= 20, `few draws: ${meshes.length}`);
  let parts = 0;
  built.group.traverse(o => { if (o.isMesh && !o.visible && partOf(o) !== null) parts++; });
  assert.ok(parts > 40, `the parts' own meshes stay, hidden (${parts})`);
});

test('the batches cover exactly the parts\' own shapes, and a finger still finds a part', () => {
  const built = buildRobot(starterRobot(), () => {});
  built.group.updateMatrixWorld(true);
  const own = new Box3(), batched = new Box3();
  built.group.traverse(o => { if (o.isMesh && !o.visible) own.expandByObject(o, true); });
  for (const b of built.batches) { b.geometry.computeBoundingBox(); batched.union(b.geometry.boundingBox); }
  assert.ok(own.min.distanceTo(batched.min) < 1e-6 && own.max.distanceTo(batched.max) < 1e-6, 'same outline');
  const ray = new Raycaster(new Vector3(0, 2, 30), new Vector3(0, 0, -1));
  const hit = ray.intersectObject(built.group, true)[0];
  assert.ok(hit && partOf(hit.object) !== null, 'a ray from the front hits a part (not a batch)');
});

test('a hidden piece folds its shapes into nothing; the others keep theirs', () => {
  const built = buildRobot(starterRobot(), () => {});
  const { skeleton } = built.batches[0], piece = skeleton.bones[1];
  piece.visible = false;
  built.group.updateMatrixWorld(true);
  skeleton.update();
  const m = skeleton.boneMatrices;
  assert.ok(m.slice(16, 32).every(v => v === 0), 'the hidden piece: an all-zero matrix');
  assert.ok(m.slice(0, 16).some(v => v !== 0), 'a shown piece: its own matrix');
});
