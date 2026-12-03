/* The weight view's sums (src/workshop/balance.js) against the real physics (D-064): a build they call red really tips
   over in Rapier, a green one stands – as built and with its servos turned to the worst pose. Run: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { PARTS } from '../../src/parts/registry.js';
import { starterRobot } from '../../src/parts/starter.js';
import { buildRobot } from '../../src/parts/build.js';
import { createWorld } from '../../src/sim/world.js';
import { addRobot } from '../../src/sim/robot.js';
import { balanceOf, hullOf, marginIn } from '../../src/workshop/balance.js';
import { BUILDS } from '../builds.mjs';

/** `count` long arms in a row out from socket `socket` of part `from`, numbered from n, with part `end` on the last one. */
const arms = (from, socket, n, count, end) => [
  ...Array.from({ length: count }, (_, i) => ({ n: n + i, part: 'arm-long', on: i ? [n + i - 1, 'end'] : [from, socket], turn: 0 })),
  { n: n + count, part: end, on: [n + count - 1, 'end'], turn: 0 },
];
/** A robot from a list of parts, a wire from the battery numbered `source` to every part that uses power. */
const robot = (parts, source) => ({ id: 't', v: 1, name: '', parts, wires: parts.filter(p => !['none', 'source'].includes(PARTS.get(p.part).power)).map(p => ({ from: source, to: p.n })) });

const plateCar = BUILDS.plateCar().parts;                 // plate, two wheels, a caster, the brain (5) and a battery (6)
const car3 = [{ n: 1, part: 'chassis-car3' }, { n: 2, part: 'brain', on: [1, 'top'], turn: 0 }, { n: 3, part: 'power-aa', on: [1, 'back'], turn: 0 }];
const OURS = {
  /** The plate car without its caster: two wheels only. It falls on its nose. */
  noCaster: () => robot(plateCar.filter(p => p.part !== 'mover-caster'), 6),
  /** The plate car with three long arms and a battery sticking out of the brain's left ear: heavy on one side. */
  lopsided: () => robot([...plateCar, ...arms(5, 'left', 10, 3, 'power-aa')], 6),
  /** The same with the same weight out of the right ear too: balanced. */
  balanced: () => robot([...plateCar, ...arms(5, 'left', 10, 3, 'power-aa'), ...arms(5, 'right', 20, 3, 'power-aa')], 6),
  /** The 3-wheeler with a servo on the brain's ear lifting two long arms with a battery on the end: fine with the arm up. */
  longReach: () => robot([...car3, { n: 4, part: 'servo-disk', on: [2, 'left'], turn: 3 }, ...arms(4, 'horn', 10, 2, 'power-aa')], 3),
  /** …and with three long arms. */
  longerReach: () => robot([...car3, { n: 4, part: 'servo-disk', on: [2, 'left'], turn: 3 }, ...arms(4, 'horn', 10, 3, 'power-aa')], 3),
};

/** How far the robot's main body leans from upright, in degrees. */
function tilt(bot) {
  const r = bot.main.rotation();
  return (Math.acos(Math.max(-1, Math.min(1, 1 - 2 * (r.x * r.x + r.z * r.z)))) * 180) / Math.PI;
}

/**
 * A saved robot in the physics, with the weight view's sums for it: { balance, bot, rest (its lean after 4 s as built),
 * swung() (its lean 8 s after its servos turned to the worst pose) }.
 */
async function stood(data) {
  const built = buildRobot(data, () => {}), balance = balanceOf(built);
  const w = await createWorld();
  w.addFloor(400, 400);
  const bot = addRobot(w, built, { pos: [0, 0.05, 0] });
  for (let i = 0; i < 240; i++) w.step();
  return {
    balance, bot, rest: tilt(bot),
    /** Turn the servos to the worst pose and wait: how far it leans then. */
    swung() {
      for (const [key, angle] of balance.worst.angles) bot.aim(key, angle);
      for (let i = 0; i < 480; i++) w.step();
      return tilt(bot);
    },
  };
}

test('the support shape goes round the points, and the margin is how far inside a point is', () => {
  const square = hullOf([[0, 0], [2, 0], [2, 2], [0, 2], [1, 1], [0.5, 1.5], [2, 2]]);
  assert.equal(square.length, 4, 'inner and doubled points are left out');
  assert.ok(Math.abs(marginIn(square, 1, 1) - 1) < 1e-9 && Math.abs(marginIn(square, 1.5, 1) - 0.5) < 1e-9, 'inside: the distance to the nearest edge');
  assert.ok(Math.abs(marginIn(square, 3, 1) + 1) < 1e-9, 'outside: below 0');
  assert.ok(marginIn(hullOf([[0, 0], [2, 0]]), 1, 0.5) < 0 && marginIn(hullOf([[0, 0]]), 0, 0) <= 0, 'a line or a spot has no inside');
  assert.equal(marginIn([], 0, 0), -Infinity);
});

test('the weight and the centre of weight are the physics engine\'s own', async () => {
  for (const make of [starterRobot, BUILDS.crane, OURS.lopsided]) {
    const data = make(), built = buildRobot(data, () => {}), balance = balanceOf(built);
    const w = await createWorld(), bot = addRobot(w, built, { pos: [3, 0, -2] });
    const sum = { m: 0, x: 0, y: 0, z: 0 };
    for (const b of built.bodies) {
      const body = bot.body(b.key), c = body.worldCom(), m = body.mass();
      sum.m += m; sum.x += c.x * m; sum.y += c.y * m; sum.z += c.z * m;
    }
    const lift = bot.main.translation().y;                // the robot's own origin, where the physics put it
    assert.ok(Math.abs(balance.mass - sum.m) < 1e-4, `${data.id}: mass ${balance.mass} vs ${sum.m}`);
    assert.ok(Math.hypot(balance.com.x + 3 - sum.x / sum.m, balance.com.y + lift - sum.y / sum.m, balance.com.z - 2 - sum.z / sum.m) < 1e-3, `${data.id}: centre of weight`);
  }
});

test('green builds stand in the physics, as built and with their servos at the worst', async () => {
  for (const [name, make] of [['starter', starterRobot], ...['car4', 'plateCar', 'boxCar', 'crane', 'scoopCar'].map(k => [k, BUILDS[k]]), ['balanced', OURS.balanced]]) {
    const s = await stood(make());
    assert.equal(s.balance.verdict, 'green', `${name} as built`);
    assert.equal(s.balance.worst.verdict, 'green', `${name} at its worst`);
    assert.ok(s.rest < 3, `${name} stands as built (leans ${s.rest.toFixed(1)}°)`);
    const swung = s.swung();
    assert.ok(swung < 3, `${name} stands with its servos at the worst (leans ${swung.toFixed(1)}°)`);
  }
});

test('red builds tip over in the physics', async () => {
  for (const name of ['noCaster', 'lopsided']) {
    const s = await stood(OURS[name]());
    assert.equal(s.balance.verdict, 'red', `${name} as built`);
    assert.ok(s.balance.margin < 0 && s.balance.slack < 0);
    assert.ok(s.rest > 10, `${name} tips (leans ${s.rest.toFixed(1)}°)`);
  }
});

test('a build that is red only with its arm swung out stands with the arm up and tips when it swings', async () => {
  for (const name of ['longReach', 'longerReach']) {
    const s = await stood(OURS[name]());
    assert.notEqual(s.balance.verdict, 'red', `${name} as built`);
    assert.equal(s.balance.worst.verdict, 'red', `${name} at its worst`);
    assert.ok(s.balance.worst.angles.size === 1 && s.balance.trail.length > 2, 'the worst pose turns its servo, and the weight has a way there');
    assert.ok(s.rest < 3, `${name} stands with the arm up (leans ${s.rest.toFixed(1)}°)`);
    const swung = s.swung();
    assert.ok(swung > 10, `${name} tips with the arm out (leans ${swung.toFixed(1)}°)`);
  }
});

test('amber is the edge: the wrist arm stands as built, and leans over with both servos at the worst', async () => {
  const s = await stood(BUILDS.wristArm());
  assert.deepEqual([s.balance.verdict, s.balance.worst.verdict], ['green', 'amber']);
  assert.ok(s.balance.worst.angles.size === 2 && s.rest < 3 && s.swung() > 10);
});

test('weight on the other side fixes a lopsided robot', () => {
  const lopsided = balanceOf(buildRobot(OURS.lopsided(), () => {})), balanced = balanceOf(buildRobot(OURS.balanced(), () => {}));
  assert.ok(lopsided.com.x > 1 && Math.abs(balanced.com.x) < 0.1, 'the centre of weight comes back to the middle');
  assert.ok(balanced.mass > lopsided.mass && balanced.slack > lopsided.slack + 20);
});

test('a robot that leans onto more wheels stands; one that would land on its bodywork tips', () => {
  for (const name of ['bigWheelCar', 'monsterCar']) assert.equal(balanceOf(buildRobot(BUILDS[name](), () => {})).verdict, 'green', name);
  const strip = balanceOf(buildRobot(OURS.noCaster(), () => {})).support.map(p => p[1]);
  assert.ok(Math.max(...strip) - Math.min(...strip) < 0.2, 'two wheels: the support is only a strip under their axle (the edge of the plate does not count)');
});

test('the worst pose never pushes an arm into the floor, and the same robot gives the same answer', () => {
  const built = buildRobot(starterRobot(), () => {}), a = balanceOf(built), b = balanceOf(buildRobot(starterRobot(), () => {}));
  assert.ok(a.worst.slack <= a.slack && a.worst.com.y > a.floor, 'the worst is no better than as built');
  assert.ok(Math.abs([...a.worst.angles.values()][0]) < 2.2, 'the starter\'s arm can\'t swing all the way down: the floor is there');
  assert.deepEqual([a.slack, a.worst.slack, [...a.worst.angles]], [b.slack, b.worst.slack, [...b.worst.angles]]);
  assert.ok(Math.abs(a.mass - 6.7) < 0.2, 'the starter weighs about 6.7');
});
