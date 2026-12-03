/* Unit tests for the wheels and bodies (src/parts/mover.js, chassis.js) driving in headless physics
   (src/sim/robot.js): a home-made car (a build plate on two loose wheels and a caster), the ready 4-wheeler and a box
   on four wheels drive straight and turn on the spot; a wheel on the left and one on the right both roll forward (the
   game works out each wheel's side and spin from where it sits); a mirrored wheel works at once; bigger wheels go faster
   but push weaker (the same motor: real physics); a wheel on top just spins. The example robots are in tools/builds.mjs. */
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

/**
 * A heavy ram (the player's kind of pusher): a build plate on two `wheel`s and a caster, a long arm sticking out of its
 * front and nine battery boxes on its top as ballast, so its tyres grip and its motors are what it pushes with.
 */
const ram = wheel => ({ id: 'ram', v: 1, name: '', wires: [], parts: [
  { n: 1, part: 'chassis-plate' }, { n: 2, part: wheel, on: [1, 'left'], turn: 0 }, { n: 3, part: wheel, on: [1, 'right'], turn: 0 },
  { n: 4, part: 'mover-caster', on: [1, 'bottom-front'], turn: 0 }, { n: 5, part: 'arm-long', on: [1, 'front'], turn: 0 },
  ...['top-back-left', 'top-back', 'top-back-right', 'top-left', 'top', 'top-right', 'top-front-left', 'top-front', 'top-front-right']
    .map((on, i) => ({ n: 6 + i, part: 'power-aa', on: [1, on], turn: 0 })),
] });

/** Robot data driven full ahead with its arm against a wall 8 units ahead: how hard it pushes the wall (after 4–5 s). */
async function push(data) {
  const w = await createWorld();
  w.addFloor(400, 400);
  const wall = w.addStatics([{ size: [20, 6, 1], pos: [0, 3, 9] }]).collider(0);
  const bot = addRobot(w, buildRobot(data, () => {}), { pos: [0, 0.05, 0] });
  for (let i = 0; i < 0.5 / STEP; i++) w.step();
  bot.drive(1, 0);
  let force = 0;
  for (let i = 0; i < 5 / STEP; i++) {
    w.step();
    if (i >= 4 / STEP) w.world.forEachCollider(c => w.world.contactPair(c, wall, m => { for (let j = 0; j < m.numContacts(); j++) force += m.contactImpulse(j); }));
  }
  w.dispose();
  return force;                                          // impulses over one second: the average force
}

test('bigger wheels go faster but push weaker: the same motor turns every wheel, speed = turning × radius, push = torque ÷ radius', async () => {
  const sizes = ['mover-wheel', 'mover-wheel-big', 'mover-wheel-monster'].map(id => {
    const link = PARTS.get(id).links.wheel;
    return { id, r: link.collider[0].r, torque: link.strength ?? 1 };   // the Tröllahjól's motor is stronger (1.5 ×)
  });
  for (const s of sizes) {
    const car = BUILDS.plateCar();
    car.parts = car.parts.map(p => (p.part === 'mover-wheel' ? { ...p, part: s.id } : p));
    Object.assign(s, { top: (await drive(car, 1, 0, 3)).fastest, push: await push(ram(s.id)) });
  }
  console.log(`  ${sizes.map(s => `${s.id} (r ${s.r}): top speed ${s.top.toFixed(1)}, pushes a wall with ${s.push.toFixed(0)}`).join('; ')}`);
  const [small, big, monster] = sizes;
  assert.ok(small.top < big.top && big.top < monster.top, 'the bigger the wheel, the faster');
  for (const s of sizes) assert.ok(Math.abs(s.top / s.r / (small.top / small.r) - 1) < 0.05, `${s.id}: its top speed is its radius × the motor's turning speed`);
  assert.ok(big.push < small.push * 0.75, 'the big wheel pushes clearly weaker than a Hjól (the same motor)');
  assert.ok(monster.push < small.push, 'the monster wheel pushes weaker than a Hjól too, with its stronger motor');
  for (const s of sizes) {
    const torque = (s.push * s.r) / s.torque, hjol = (small.push * small.r) / small.torque;
    assert.ok(Math.abs(torque / hjol - 1) < 0.1, `${s.id}: its push × radius is its motor's torque (${torque.toFixed(0)} vs ${hjol.toFixed(0)})`);
  }
});

test('a wheel on top of a body just spins like a turntable: the robot stays where it is', async () => {
  const data = { id: 'top', v: 1, name: '', parts: [{ n: 1, part: 'chassis-plate' }, { n: 2, part: 'mover-wheel-big', on: [1, 'top'], turn: 0 }], wires: [] };
  const went = await drive(data, 1, 0, 2);
  assert.ok(Math.hypot(went.x, went.z) < 0.2 && !went.wild, `it stays put (moved ${Math.hypot(went.x, went.z).toFixed(3)})`);
});
