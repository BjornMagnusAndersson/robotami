/* Unit tests for the physics world (src/sim/world.js). Rapier runs in Node too, so physics is tested without a browser. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, STEP } from '../../src/sim/world.js';

// where the dropped box lies after 1 s: stored from a real run (Rapier deterministic 0.21.0, 2026-12-01)
const GOLDEN = { x: 0.22982487082481384, y: 0.4993031620979309, z: -0.45651775598526 };

/** Drop a 1-unit box from 5 units up onto the floor and run `seconds` of physics. Returns the world and the box. */
async function dropBox(seconds) {
  const w = await createWorld();
  w.addFloor(40, 40);
  const box = w.world.createRigidBody(w.RAPIER.RigidBodyDesc.dynamic().setTranslation(0.3, 5, -0.2).setRotation({ x: 0.2, y: 0.1, z: 0, w: 0.97 }));
  w.world.createCollider(w.RAPIER.ColliderDesc.cuboid(0.5, 0.5, 0.5), box);
  for (let i = 0; i < seconds / STEP; i++) w.step();
  return { w, box };
}

test('a box falls and comes to rest on the floor', async () => {
  const { w, box } = await dropBox(3);
  const p = box.translation();
  assert.ok(Math.abs(p.y - 0.5) < 0.02, `rests on the floor (y = ${p.y})`);
  assert.ok(Math.hypot(box.linvel().x, box.linvel().y, box.linvel().z) < 0.05, 'and stays still');
  assert.equal(w.isWild(box), false);
  w.dispose();
});

test('falling takes the time real gravity takes (game units: 1 = 10 cm)', async () => {
  // from 5 units (50 cm) a free fall lasts √(2·0.5/9.81) ≈ 0.32 s, so after 0.25 s the box is still in the air
  const { w, box } = await dropBox(0.25);
  const fallen = 5 - box.translation().y;
  assert.ok(Math.abs(fallen - 0.5 * 98.1 * 0.25 ** 2) < 0.3, `fell ${fallen} units`);
  w.dispose();
});

test('the same drop gives exactly the same result, on every computer (deterministic)', async () => {
  const a = await dropBox(1), b = await dropBox(1);
  assert.deepEqual(a.box.translation(), b.box.translation());
  assert.deepEqual(a.box.rotation(), b.box.rotation());
  // stored numbers from the first run: a non-deterministic physics build, or a change in Rapier, shows up here
  assert.deepEqual({ ...a.box.translation() }, GOLDEN);
  a.w.dispose(); b.w.dispose();
});

test('a body that flies off or breaks counts as wild', async () => {
  const w = await createWorld();
  const body = w.world.createRigidBody(w.RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 1000, 0));
  assert.equal(w.isWild(body), true);
  body.setTranslation({ x: NaN, y: 0, z: 0 }, true);
  assert.equal(w.isWild(body), true);
  w.dispose();
});
