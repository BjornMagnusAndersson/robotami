/* Unit tests for the wheels and bodies (src/parts/mover.js, chassis.js) driving in headless physics
   (src/sim/robot.js): a home-made car (a build plate on two loose wheels and a caster), the ready 4-wheeler and a box
   on four wheels drive straight and turn on the spot; a wheel on the left and one on the right both roll forward (the
   game works out each wheel's side and spin from where it sits); a mirrored wheel works at once; the big wheel is
   geared for speed; a wheel on top just spins. The example robots are in tools/builds.mjs. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Euler, Quaternion } from 'three/webgpu';
import { PARTS } from '../../src/parts/index.js';
import { buildRobot } from '../../src/parts/build.js';
import { createWorld, STEP } from '../../src/sim/world.js';
import { addRobot } from '../../src/sim/robot.js';
import { addPart, mirrorPart } from '../../src/workshop/edit.js';
import { driveFindings, wireFindings, cableFindings } from '../validate.mjs';
import { BUILDS } from '../builds.mjs';

/**
 * Put robot data down on a big floor, let it settle for 0.5 s, then hold the drive buttons at (forward, turn) for
 * `seconds`. Returns where its main body went (x, z), how far it turned (yaw, radians), its fastest forward speed
 * and whether the physics went wild.
 */
async function drive(data, forward, turn, seconds) {
  const w = await createWorld();
  w.addFloor(400, 400);
  const bot = addRobot(w, buildRobot(data, () => {}), { pos: [0, 0.05, 0] });
  for (let i = 0; i < 0.5 / STEP; i++) w.step();
  const start = bot.main.translation();
  bot.drive(forward, turn);
  let fastest = 0;
  for (let i = 0; i < seconds / STEP; i++) { w.step(); fastest = Math.max(fastest, bot.main.linvel().z); }
  const p = bot.main.translation(), r = bot.main.rotation();
  const out = { x: p.x - start.x, z: p.z - start.z, yaw: new Euler().setFromQuaternion(new Quaternion(r.x, r.y, r.z, r.w), 'YXZ').y, fastest, wild: bot.isWild() };
  w.dispose();
  return out;
}

for (const name of ['plateCar', 'car4', 'boxCar']) {
  test(`${name}: rests level on its wheels, drives straight, turns on the spot both ways, wired sensibly`, async () => {
    const ahead = await drive(BUILDS[name](), 1, 0, 2), left = await drive(BUILDS[name](), 0, 1, 1);
    console.log(`  ${name}: ${ahead.z.toFixed(1)} units forward in 2 s (${ahead.x.toFixed(2)} sideways, turned ${ahead.yaw.toFixed(3)} rad), turned ${left.yaw.toFixed(2)} rad in 1 s`);
    assert.deepEqual(await driveFindings(BUILDS[name]()), []);
    assert.deepEqual(wireFindings(BUILDS[name](), PARTS.get), []);
    assert.ok(buildRobot(BUILDS[name](), () => assert.fail('nothing reported')).robot.parts.length === BUILDS[name]().parts.length);
  });
}

test("the ready 4-wheeler's cable runs outside its body", () => {
  assert.deepEqual(cableFindings(buildRobot(BUILDS.car4(), () => {})), []);
});

test('one loose wheel on the left and one on the right both roll the robot forward', async () => {
  // a plate on its caster and one wheel: driven, it goes forward and swings round the side with no wheel
  for (const [side, way] of [['left', -1], ['right', 1]]) {
    const data = { id: 'one', v: 1, name: '', parts: [{ n: 1, part: 'chassis-plate' }, { n: 2, part: 'mover-wheel', on: [1, side], turn: 0 },
      { n: 3, part: 'mover-caster', on: [1, 'bottom-front'], turn: 0 }, { n: 4, part: 'mover-caster', on: [1, 'bottom-back'], turn: 0 }], wires: [] };
    const went = await drive(data, 0.5, 0, 0.6);
    console.log(`  a wheel on the ${side}: ${went.z.toFixed(2)} forward, turned ${went.yaw.toFixed(2)} rad`);
    assert.ok(went.z > 0.3, `the ${side} wheel rolls it forward (${went.z.toFixed(2)})`);
    assert.ok(Math.sign(went.yaw) === way, `and it swings towards the side with no wheel (${went.yaw.toFixed(2)} rad)`);
  }
});

test('a wheel mirrored to the other side in the workshop works at once: the car drives straight', async () => {
  let robot = { id: 'm', v: 1, name: '', parts: [{ n: 1, part: 'chassis-plate' }], wires: [] };
  robot = addPart(robot, { part: 'mover-caster', on: [1, 'bottom-front'] }).robot;
  robot = addPart(robot, { part: 'mover-wheel', on: [1, 'left'] }).robot;
  robot = mirrorPart(robot, 3).robot;
  assert.deepEqual(robot.parts.find(p => p.n === 4)?.on, [1, 'right']);
  const went = await drive(robot, 1, 0, 2);
  assert.ok(went.z > 15 && Math.abs(went.yaw) < 0.15, `it drives straight (${went.z.toFixed(1)} units, turned ${went.yaw.toFixed(3)} rad)`);
});

test('the big wheel is geared for speed: it starts more gently but reaches a higher top speed', async () => {
  const small = BUILDS.plateCar(), big = BUILDS.bigWheelCar();
  const [s1, b1, s3, b3] = [await drive(small, 1, 0, 1), await drive(big, 1, 0, 1), await drive(small, 1, 0, 3), await drive(big, 1, 0, 3)];
  console.log(`  after 1 s: Hjól ${s1.z.toFixed(1)}, Stórhjól ${b1.z.toFixed(1)} units; after 3 s: ${s3.z.toFixed(1)} and ${b3.z.toFixed(1)}; top speeds ${s3.fastest.toFixed(1)} and ${b3.fastest.toFixed(1)}`);
  assert.ok(b1.z < s1.z - 1, 'after 1 s the big wheels are behind');
  assert.ok(b3.z > s3.z + 5, 'after 3 s they are well ahead');
  assert.ok(b3.fastest > s3.fastest * 1.25, 'their top speed is higher');
  assert.ok(!b3.wild && Math.abs(b3.yaw) < 0.15, 'and they drive straight');
});

test('a wheel on top of a body just spins like a turntable: the robot stays where it is', async () => {
  const data = { id: 'top', v: 1, name: '', parts: [{ n: 1, part: 'chassis-plate' }, { n: 2, part: 'mover-wheel-big', on: [1, 'top'], turn: 0 }], wires: [] };
  const went = await drive(data, 1, 0, 2);
  assert.ok(Math.hypot(went.x, went.z) < 0.2 && !went.wild, `it stays put (moved ${Math.hypot(went.x, went.z).toFixed(3)})`);
});
