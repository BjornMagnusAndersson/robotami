/* Unit tests for the test hall's physics shapes (LAYOUT in src/scenes/hall.js, added with addStatics in
   src/sim/world.js): the floor, the ramp and the low walls are where the pictures show them. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LAYOUT } from '../../src/scenes/hall.js';
import { createWorld, STEP } from '../../src/sim/world.js';

/** A world with the hall's fixed shapes in it (stepped once, so ray tests see them). */
async function hallWorld() {
  const w = await createWorld();
  w.addStatics(LAYOUT.statics);
  w.step();
  return w;
}

/** Height of the first surface straight down from high above (x, z). */
function groundAt(w, x, z) {
  const hit = w.world.castRay(new w.RAPIER.Ray({ x, y: 20, z }, { x: 0, y: -1, z: 0 }), 40, true);
  return 20 - hit.timeOfImpact;
}

test('the floor is at height 0 where the robot starts and under every crate', async () => {
  const w = await hallWorld();
  const [x, , z] = LAYOUT.spawn.pos;
  assert.ok(Math.abs(groundAt(w, x, z)) < 1e-4, 'start spot');
  for (const c of LAYOUT.crates) assert.ok(Math.abs(groundAt(w, c.pos[0], c.pos[2])) < 1e-4, `crate at ${c.pos}`);
  w.dispose();
});

test('the ramp rises evenly from the floor to its flat top and down again (x 9 to 17)', async () => {
  const w = await hallWorld();
  // up from z = 9 (floor) to z = −1 (height 2), flat to z = −7, down to z = −17
  for (const [z, y] of [[10, 0], [8, 0.2], [4, 1], [0, 1.8], [-4, 2], [-12, 1], [-16.5, 0.1], [-18, 0]]) {
    for (const x of [9.5, 13, 16.5]) {
      const h = groundAt(w, x, z);
      assert.ok(Math.abs(h - y) < 0.01, `at x ${x}, z ${z}: height ${h}, expected ${y}`);
    }
  }
  w.dispose();
});

test('a fast ball rolled at the low walls stays inside the driving area', async () => {
  const w = await hallWorld();
  const { RAPIER, world } = w;
  const ball = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 0.5, 0).setLinvel(40, 0, 25));
  world.createCollider(RAPIER.ColliderDesc.ball(0.5), ball);
  for (let i = 0; i < 3 / STEP; i++) w.step();
  const p = ball.translation();
  assert.ok(Math.abs(p.x) < 25 && Math.abs(p.z) < 25 && p.y > 0, `ball at ${p.x}, ${p.y}, ${p.z}`);
  w.dispose();
});
