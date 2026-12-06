/* Unit tests for the test hall's physics shapes (LAYOUT in src/scenes/hall.js, added with addStatics in
   src/sim/world.js): the floor, the ramp hill, the jump ramp, the goal and the low walls are where the pictures
   show them. (The toys themselves: toys.test.mjs.) */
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

test('the floor is at height 0 where the robot starts, under every toy (the throwing balls: on the rack) and on the Geysir pad', async () => {
  const w = await hallWorld();
  const [x, , z] = LAYOUT.spawn.pos;
  assert.ok(Math.abs(groundAt(w, x, z)) < 1e-4, 'start spot');
  for (const t of LAYOUT.toys.filter(t => t.kind !== 'throwBall' && !t.hinge)) assert.ok(Math.abs(groundAt(w, t.pos[0], t.pos[2])) < 1e-4, `${t.kind} at ${t.pos}`);   // (the seesaw turns over its stand)
  for (const t of LAYOUT.toys.filter(t => t.kind === 'throwBall')) {   // the throwing balls lie in the rack's trough
    assert.ok(Math.abs(groundAt(w, t.pos[0], t.pos[2]) - (t.pos[1] - t.shape.r)) < 0.02, `a throwing ball on the rack's floor at ${t.pos}`);
  }
  assert.ok(Math.abs(groundAt(w, ...LAYOUT.geysir.centre)) < 1e-4, 'Geysir pad');
  w.dispose();
});

test('the jump ramp rises to its lip, drops steeply behind it and runs out in a low tail (x 17.5 to 24.5)', async () => {
  const w = await hallWorld();
  // up from z = 5.5 (floor) to z = 0.4 (height 1.5), flat to z = −0.4, steeply down to z = −1.1 (0.3), the tail to z = −4
  for (const [z, y] of [[6.5, 0], [5, 0.15], [3, 0.74], [0, 1.5], [-0.75, 0.9], [-2.55, 0.15], [-4.5, 0]]) {
    for (const x of [18, 21, 24]) {
      const h = groundAt(w, x, z);
      assert.ok(Math.abs(h - y) < 0.01, `at x ${x}, z ${z}: height ${h}, expected ${y}`);
    }
  }
  w.dispose();
});

test('a ball kicked hard into the goal is caught by the net (never through it)', async () => {
  const w = await hallWorld();
  const { RAPIER, world } = w, { min, max } = LAYOUT.goal;
  const ball = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation((min[0] + max[0]) / 2, 1.4, -16).setLinvel(0, 3, -40));
  world.createCollider(RAPIER.ColliderDesc.ball(1.4), ball);
  let deepest = 0;
  for (let i = 0; i < 2 / STEP; i++) { w.step(); deepest = Math.min(deepest, ball.translation().z); }
  const p = ball.translation();
  assert.ok(deepest < max[2] && deepest > min[2], `it went in, as deep as z ${deepest}, and not through the back (${min[2]})`);
  assert.ok(p.x > min[0] && p.x < max[0] && p.y < max[1], `between the posts, under the bar (${p.x}, ${p.y}, ${p.z})`);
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
