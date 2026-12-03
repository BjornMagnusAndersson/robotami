/* A robot's facts (src/workshop/facts.js) – what the learning report compares to tell a fix from a change:
   - the starter robot and every example robot: no part without power, never enough asked to trip a fuse;
   - demandOf (src/sim/power.js) agrees with the power model in physics: a robot it says asks over 1.5 × the capacity
     really trips its fuse when driven, and the same robot on a power pack (asking no more than it can give) doesn't;
   - balance, arms and wires in the facts follow the robot: a lopsided build is red and its balanced twin isn't, a long
     arm's load is heavier to hold than a short arm's, a wire taken away leaves a part without power. Run: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { starterRobot } from '../../src/parts/starter.js';
import { buildRobot } from '../../src/parts/build.js';
import { POWER } from '../../src/sim/power.js';
import { robotFacts, areaOf } from '../../src/workshop/facts.js';
import { removeWire } from '../../src/workshop/edit.js';
import { BUILDS, POWER_BUILDS } from '../builds.mjs';
import { ROBOTS, powerDrive } from './robots.mjs';

/** The facts of a saved robot. */
const facts = data => robotFacts(buildRobot(data, () => {}));
/** The most a source is asked for at full use, against what it can give. */
const worstShare = f => Math.max(0, ...f.sources.map(s => s.need / s.cap));

test('the starter robot: one battery box asked for less than it gives, everything wired, one servo that lifts, ready to drive', () => {
  const f = facts(starterRobot());
  assert.deepEqual(f.sources.map(s => [s.part, s.cap, s.energy]), [['power-aa', 5, 8]]);
  assert.ok(f.sources[0].need > 0 && f.sources[0].need <= 5, `it asks ${f.sources[0].need}`);
  assert.deepEqual([f.unpowered, f.hot, f.goal, f.wires], [[], [], 'goalDrive', 3]);
  assert.equal(f.arms.length, 1);
  assert.ok(f.arms[0].lifts && f.arms[0].load > 0);
  assert.deepEqual([f.arms[0].at, f.arms[0].strength], ['2:left', 1], "the servo on the brain's left ear, a plain Servó");
  assert.notEqual(f.verdict, 'red');
  assert.ok(f.height > 0 && f.area > 0 && f.mass > 0);
  assert.deepEqual(f.ids, [...f.ids].sort(), 'the part ids, sorted');
});

test('every example robot is wired and never asks enough to trip a fuse – not even with every part working at once', () => {
  // (the buttons move one servo at a time, so a crane's two servos at once is more than the hall ever asks: see power.test.mjs)
  for (const [name, make] of Object.entries(BUILDS)) {
    const f = facts(make());
    assert.deepEqual(f.unpowered, [], name);
    assert.ok(worstShare(f) <= POWER.trip, `${name} asks ${worstShare(f).toFixed(2)} × the capacity`);
  }
});

test('demandOf agrees with the power model: over 1.5 × the capacity the fuse really rests; on a power pack it does not', async () => {
  const fuse = POWER_BUILDS.fuseCar(), fixed = { ...fuse, parts: fuse.parts.map(p => (p.part === 'power-aa' ? { ...p, part: 'power-pack' } : p)) };
  assert.ok(worstShare(facts(fuse)) > POWER.trip, `the fuse car asks ${worstShare(facts(fuse)).toFixed(2)} × its battery box`);
  assert.ok((await powerDrive(fuse, 3)).includes('trip'), 'and its fuse trips when it drives');
  assert.ok(worstShare(facts(fixed)) <= 1, `on a power pack it asks ${worstShare(facts(fixed)).toFixed(2)} ×`);
  assert.deepEqual(await powerDrive(fixed, 3), [], 'and nothing trips');
  const sag = facts(POWER_BUILDS.hungryCar());
  assert.ok(worstShare(sag) > 1 && worstShare(sag) <= POWER.trip, 'the hungry car sags but stays under the fuse');
  assert.deepEqual(facts(POWER_BUILDS.lightningCar()).hot.length, 3, 'the lightning pack is too strong for all three parts');
});

test('balance: the lopsided build is red, its balanced twin is not and stands on a shape as wide', () => {
  const lop = facts(ROBOTS.lopsided()), even = facts(ROBOTS.balanced());
  assert.equal(lop.verdict, 'red');
  assert.notEqual(even.verdict, 'red');
  assert.equal(lop.goal, 'goalBalance', 'a robot that tips: Hannes\'s first goal is its balance');
  assert.ok(Math.abs(even.area - lop.area) < 0.05 * lop.area);
  assert.equal(areaOf([[0, 0], [2, 0], [2, 3], [0, 3]]), 6);
  assert.equal(areaOf([[0, 0], [2, 0]]), 0, 'a line has no area');
});

test('arms: a long arm is heavier to hold than a short one; a wire taken away leaves its part without power', () => {
  const short = facts(starterRobot()), long = facts(ROBOTS.longArm());
  assert.ok(long.arms[0].load > 1.25 * short.arms[0].load, `long ${long.arms[0].load.toFixed(2)}, short ${short.arms[0].load.toFixed(2)}`);
  const unwired = facts(removeWire(starterRobot(), 3, 4));
  assert.deepEqual([unwired.unpowered, unwired.goal, unwired.wires], [[4], 'goalWire', 2]);
});
