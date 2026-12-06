/* The bowling pins stay in the hall whatever a robot does (B-074): they fall and roll like real pins, and none ever
   goes wild (RA-F02) and jumps back to its spot by itself. Real physics in Node, in the test hall with its toys:
   - a pin that lies against a robot resting beside it is not put to rest with the others (put to sleep out of the
     robot's awake island, it fell through the floor, asleep);
   - a pin never flies faster than TOP_SPEED, so a robot can't fire one out of the hall;
   - weird robots (the fuzz's) that drive, swing and dance among the pins never make one go wild. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { buildRobot } from '../../src/parts/build.js';
import { createWorld, STEP } from '../../src/sim/world.js';
import { addRobot, clearSpot } from '../../src/sim/robot.js';
import { addToys, TOP_SPEED } from '../../src/sim/toys.js';
import { createPower } from '../../src/sim/power.js';
import { createRng } from '../../src/core/rng.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { randomRobot } from '../fuzz.mjs';

const SECOND = Math.round(1 / STEP);
const HALL = 38;                                          // the hall's floor reaches this far from the middle (ROOM.half in src/scenes/hall.js)

/** The hall with its toys; reports collects the error codes. Returns { w, toys, reports, step() } (step: one physics step and the toys' check). */
async function hall() {
  const w = await createWorld(), reports = [];
  w.addStatics(LAYOUT.statics);
  const toys = addToys(w, LAYOUT.toys, LAYOUT.goal, (code, detail) => reports.push(`${code} ${detail}`));
  toys.tidy();
  let tick = 0;
  return { w, toys, reports, step() { w.step(); toys.step(tick++); } };
}

/** The pins of a hall. */
const pinsOf = toys => toys.list.filter(e => e.toy.kind === 'pin');

/** True when every pin is inside the hall and above the floor (nothing flew off or fell through). */
const inHall = pins => pins.every(({ body }) => { const p = body.translation(); return Math.abs(p.x) < HALL && Math.abs(p.z) < HALL && p.y > -0.5 && p.y < 10; });

test('a pin lying against a robot that rests beside it is not put to sleep with the others', async () => {
  const h = await hall(), pins = pinsOf(h.toys), [first] = pins;
  const { RAPIER, world } = h.w;
  first.body.setTranslation({ x: 3.5, y: 0.5, z: -3 }, true);
  first.body.setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }, true);          // on its side
  const at = first.body.translation();
  // something awake (it never sleeps, like a robot being driven) rests on the floor right against the lying pin's side
  const robot = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, 1, at.z - 1.6).setCanSleep(false));
  world.createCollider(RAPIER.ColliderDesc.cuboid(1, 1, 1).setMass(10), robot);
  for (let i = 0; i < 6 * SECOND; i++) h.step();
  assert.ok(inHall(pins), `no pin fell through the floor or flew off (the lying one is at y ${first.body.translation().y.toFixed(2)})`);
  assert.deepEqual(h.reports, [], 'no pin went wild');
  h.w.dispose();
});

test('a pin shot off at a cannonball speed is slowed down and stays in the hall', async () => {
  const h = await hall(), [first] = pinsOf(h.toys);
  first.body.setLinvel({ x: 100, y: 100, z: 0 }, true);                                   // 14 m/s, up and out
  h.step();
  const v = first.body.linvel();
  assert.ok(Math.hypot(v.x, v.y, v.z) <= TOP_SPEED + 1e-6, `slowed to ${TOP_SPEED} units/s (${Math.hypot(v.x, v.y, v.z).toFixed(1)})`);
  assert.ok(v.x > 0 && v.y > 0, 'still flying the same way');
  for (let i = 0; i < 10 * SECOND; i++) h.step();
  assert.deepEqual(h.reports, [], 'it did not go wild');
  assert.ok(inHall(pinsOf(h.toys)), 'it landed in the hall');
  h.w.dispose();
});

/**
 * A weird robot (the fuzz's, seed `9:n`) dropped among the pins and driven at random for 20 s: arms and claws swung,
 * turning and driving back and forth. Returns { reports, pins (all in the hall) }.
 */
async function weirdAmongPins(n) {
  const { data } = randomRobot(`9:${n}`), rng = createRng(`pins:${n}`);
  const built = buildRobot(data, () => {});
  const h = await hall();
  const where = { pos: [3.5 + rng.range(-2, 2), 0.05, -2 + rng.range(-2, 5)], yaw: rng.range(0, 6.28) };
  const spawn = { pos: clearSpot(built, { ...where, area: LAYOUT.spawn.area }, LAYOUT.statics), yaw: where.yaw };
  const bot = addRobot(h.w, built, spawn);
  const power = createPower(built.robot);
  bot.power(power.gains);
  const joints = built.bodies.filter(b => ['servo', 'finger'].includes(b.joint?.link.joint)).map(b => b.key);
  let forward = 0, turn = 0;
  for (let i = 0; i < 20 * SECOND; i++) {
    if (i % 20 === 0) {
      forward = rng.pick([-1, 0, 1, 1]);
      turn = rng.pick([-1, 0, 0, 1]);
      if (joints.length && rng.chance(0.5)) bot.aim(rng.pick(joints), rng.pick([0, 1.5, -0.1, 0.6, rng.range(-2, 2)]));
    }
    bot.drive(forward, turn * 0.5);
    if (power.step(bot.work)) bot.power(power.gains);
    h.step();
    bot.remember();
    if (bot.isWild()) bot.reset(spawn.pos, spawn.yaw);                    // as the game does: a robot gone wild is put back
  }
  const result = { reports: h.reports, inHall: inHall(pinsOf(h.toys)) };
  bot.remove();
  h.w.dispose();
  return result;
}

// seeds whose robots shot pins into the floor or out of the hall before the fix (RA-F02 pin, 1 to 8 times each)
for (const n of [8, 28, 94, 96]) {
  test(`a weird robot (fuzz 9:${n}) driving and swinging among the pins never makes one go wild`, async () => {
    const { reports, inHall } = await weirdAmongPins(n);
    assert.deepEqual(reports, [], 'no RA-F02');
    assert.ok(inHall, 'every pin is in the hall');
  });
}
