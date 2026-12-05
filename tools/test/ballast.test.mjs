/* The Lóð (a heavy weight) and the armour wedge (Brynja) in the physics (src/parts/tool.js): a Lóð low in a robot makes
   it harder to tip on a tilted floor and one up high makes it easier, and the weight view says the same; a robot driven
   at the armour rides up it instead of getting under, the armour lifts a robot it drives into, a crate is pushed along
   in front of it; weird robots full of them stay sane. Run: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { starterRobot } from '../../src/parts/starter.js';
import { buildRobot } from '../../src/parts/build.js';
import { MAX_PARTS } from '../../src/parts/robot.js';
import { freeSockets } from '../../src/workshop/edit.js';
import { balanceOf } from '../../src/workshop/balance.js';
import { createWorld, STEP, GRAVITY } from '../../src/sim/world.js';
import { addRobot } from '../../src/sim/robot.js';
import { createRng } from '../../src/core/rng.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { BUILDS } from '../builds.mjs';
import { ROBOTS } from './robots.mjs';
import { randomRobot, checkRobot } from '../fuzz.mjs';

/** A saved robot with more parts on it ([{ part, on, turn? }]), numbered after its own. */
function plus(data, ...more) {
  const n = Math.max(...data.parts.map(p => p.n));
  return { ...data, parts: [...data.parts, ...more.map((p, i) => ({ n: n + 1 + i, turn: 0, ...p }))] };
}

/** How far a body leans from upright, in degrees. */
function lean(body) {
  const r = body.rotation();
  return (Math.acos(Math.max(-1, Math.min(1, 1 - 2 * (r.x * r.x + r.z * r.z)))) * 180) / Math.PI;
}

/**
 * The tilt table (lesson 20's Hallaborð): the floor tilts half a degree at a time towards the robot's left (side 1)
 * or right (-1), with a low stop lip on that side so it can't slide off; returns the slope in degrees at which it
 * tips over (leans past 25°). The world's pull is turned instead of the floor – the same thing for the robot.
 */
async function tipsAt(data, side) {
  const built = buildRobot(data, () => assert.fail('nothing reported')), w = await createWorld();
  w.addFloor(400, 400);
  w.addStatics([{ type: 'box', size: [0.6, 0.6, 40], pos: [side * 4.2, 0.3, 0] }]);
  const bot = addRobot(w, built, { pos: [0, 0.05, 0] });
  for (let i = 0; i < 60; i++) w.step();
  let slope = 0;
  while (slope < 85) {
    const a = (slope * Math.PI) / 180;
    w.world.gravity = { x: side * GRAVITY * Math.sin(a), y: -GRAVITY * Math.cos(a), z: 0 };
    for (const b of built.bodies) bot.body(b.key).wakeUp();          // (a sleeping robot doesn't feel the new pull)
    for (let i = 0; i < 6; i++) w.step();
    if (lean(bot.main) > 25) break;
    slope += 0.5;
  }
  w.dispose();
  return slope;
}

/** The weight view's sums for a saved robot. */
const weigh = data => balanceOf(buildRobot(data, () => {}));

test('a Lóð low on the robot makes it harder to tip on a tilted floor, a Lóð on its head easier – and the weight view agrees', async () => {
  const builds = {
    starter: starterRobot(),
    'a Lóð low on each side': BUILDS.steadyCar(),
    'a Lóð on its head': plus(starterRobot(), { part: 'ballast', on: [2, 'top'] }),
  };
  const tips = {}, sums = {};
  for (const [name, data] of Object.entries(builds)) {
    tips[name] = [await tipsAt(data, 1), await tipsAt(data, -1)];
    sums[name] = weigh(data);
    console.log(`  ${name}: tips at ${tips[name][0]}° to the left, ${tips[name][1]}° to the right; centre of weight ${sums[name].com.y.toFixed(2)} high, slack ${sums[name].slack.toFixed(1)}°, ${sums[name].verdict}`);
  }
  const [low, high, plain] = [tips['a Lóð low on each side'], tips['a Lóð on its head'], tips.starter];
  for (const i of [0, 1]) {
    assert.ok(low[i] >= plain[i] + 8, `low Lóð: ${low[i]}° against the starter's ${plain[i]}°`);
    assert.ok(high[i] <= plain[i] - 5, `Lóð on its head: ${high[i]}° against the starter's ${plain[i]}°`);
  }
  // the weight view: the dot drops with the Lóð low and rises with it high; the slope it stands goes up and down with it
  assert.ok(sums['a Lóð low on each side'].com.y < sums.starter.com.y - 0.1 && sums['a Lóð on its head'].com.y > sums.starter.com.y + 0.4);
  assert.ok(sums['a Lóð low on each side'].slack > sums.starter.slack + 2 && sums['a Lóð on its head'].slack < sums.starter.slack - 2);
});

test('the weight view: a Lóð on the other side from a long arm turns amber to green (a counterweight), on the same side it gets worse; Lóð piled on its head make it amber', () => {
  const arm = weigh(ROBOTS.longerReach());
  const other = weigh(plus(ROBOTS.longerReach(), { part: 'ballast', on: [1, 'right'] }));
  const same = weigh(plus(ROBOTS.longerReach(), { part: 'ballast', on: [1, 'left'] }));
  console.log(`  three long arms off the left ear: ${arm.verdict} (slack ${arm.slack.toFixed(1)}°); a Lóð on the car's right: ${other.verdict} (${other.slack.toFixed(1)}°), on its left: ${same.verdict} (${same.slack.toFixed(1)}°)`);
  assert.equal(arm.verdict, 'amber');
  assert.equal(other.verdict, 'green');
  assert.ok(same.slack < arm.slack, 'on the arm\'s side it leans further');
  const starter = weigh(starterRobot()), piled = weigh(plus(starterRobot(), { part: 'ballast', on: [2, 'top'] }, { part: 'ballast', on: [7, 'top'] }));
  console.log(`  the starter at its worst: ${starter.worst.verdict} (${starter.worst.slack.toFixed(1)}°); two Lóð stacked on its head: ${piled.worst.verdict} (${piled.worst.slack.toFixed(1)}°)`);
  assert.deepEqual([starter.worst.verdict, piled.worst.verdict], ['green', 'amber'], 'a Lóð stacks on a Lóð (its top socket)');
});

/**
 * Robot `driver` drives at full speed for 3 s into robot `parked`, which stands 12 ahead facing it. Returns the most
 * each of them leaned (degrees): { driver, parked }.
 */
async function ram(driver, parked) {
  const w = await createWorld();
  w.addFloor(400, 400);
  const a = addRobot(w, buildRobot(driver, () => {}), { pos: [0, 0.05, 0] });
  const b = addRobot(w, buildRobot(parked, () => {}), { pos: [0, 0.05, 12], yaw: Math.PI, team: 1 });
  for (let i = 0; i < 30; i++) w.step();
  a.drive(1, 0);
  const most = { driver: 0, parked: 0 };
  for (let i = 0; i < 3 / STEP; i++) {
    w.step();
    most.driver = Math.max(most.driver, lean(a.main));
    most.parked = Math.max(most.parked, lean(b.main));
  }
  w.dispose();
  return most;
}

test('the armour wedge: a robot driven at it rides up it instead of getting under, and it lifts a robot it drives into', async () => {
  const plain = await ram(BUILDS.flipperCar(), starterRobot()), armoured = await ram(BUILDS.flipperCar(), BUILDS.armourCar());
  console.log(`  the flipper car into the starter: it gets under and tips it ${plain.parked.toFixed(0)}° (leaning ${plain.driver.toFixed(0)}° itself); into the armoured starter: it rides up the armour (${armoured.driver.toFixed(0)}°), the armoured robot leans ${armoured.parked.toFixed(0)}°`);
  assert.ok(plain.parked > 10 && plain.driver < 10, 'without armour the flipper car\'s low front gets under the starter');
  assert.ok(armoured.parked < 3 && armoured.driver > 20, 'with armour the flipper car climbs the wedge');
  const push = await ram(starterRobot(), starterRobot()), lift = await ram(BUILDS.armourCar(), starterRobot());
  console.log(`  the starter driven into a starter tips it ${push.parked.toFixed(0)}°; the armoured starter tips it ${lift.parked.toFixed(0)}°`);
  assert.ok(push.parked < 3 && lift.parked > 10, 'the armour gets under a robot with a caster in front');
});

test('the armour wedge pushes a crate along in front of it (a flat box on a flat floor can\'t be got under)', async () => {
  const w = await createWorld();
  w.addFloor(400, 400);
  const bot = addRobot(w, buildRobot(BUILDS.armourCar(), () => {}), { pos: [0, 0.05, 0] });
  const crate = w.addLoose({ ...LAYOUT.toys.find(t => t.kind === 'crate'), pos: [0, 1, 8] });
  for (let i = 0; i < 30; i++) w.step();
  bot.drive(1, 0);
  let top = 0, pitch = 0;
  for (let i = 0; i < 3 / STEP; i++) {
    w.step();
    top = Math.max(top, crate.translation().y);
    pitch = Math.max(pitch, lean(bot.main));
  }
  const ahead = crate.translation().z - bot.main.translation().z;
  w.dispose();
  console.log(`  the crate rose to ${top.toFixed(2)} (from 1), ends ${ahead.toFixed(1)} ahead of the robot, which leaned ${pitch.toFixed(1)}°`);
  assert.ok(top < 1.15 && ahead > 4 && pitch < 3, 'pushed along on the floor, in front of the lip; the robot stays level');
});

test('weird robots with Lóð and armour wedges all over them build, drive and reset sanely', async () => {
  const rng = createRng('ballast-armour'), bad = [];
  let robots = 0;
  for (let i = 0; robots < 30; i++) {
    const { data, tricks, allowed } = randomRobot(`lóð:${i}`);
    if (tricks.length) continue;                         // (broken saved data is the main fuzz test's job)
    for (let k = rng.int(1, 4); k > 0 && data.parts.length < MAX_PARTS; k--) {
      const free = freeSockets(data);
      if (!free.length) break;
      const spot = rng.pick(free);
      data.parts.push({ n: Math.max(...data.parts.map(p => p.n)) + 1, part: rng.pick(['ballast', 'ballast', 'armour-wedge']), on: [spot.n, spot.socket], turn: rng.int(0, 3) });
    }
    const { findings } = await checkRobot({ data, allowed }, `lóð:${i}`);
    if (findings.length) bad.push(`lóð:${i} ${findings.join(' | ')}`);
    robots++;
  }
  assert.deepEqual(bad, []);
});
