/* Unit tests for Hannes's lean warning in the test hall (src/sim/lean.js, robot.js tilt, PLAYTEST batch 3).
   - His case (the owner on the iPad, 3 Dec): the starter robot with a long arm holding a pin, driven fast and then
     backed hard – it leans far over: the watch speaks, and says why: too fast for how high it is. What the old lines
     watched shows why they kept quiet: the pin is no strain for the servo (too heavy needs it lifting and falling far
     behind or tipping), and the weight view calls the robot green/amber, never red (tips as it stands).
   - A load far out, standing still: the long arm lowered forward with a crate in the gripper, or with a heavy wheel
     bolted on its end – the watch speaks, and says the weight is far out.
   - Quiet when nothing is wrong: the starter robot (short arm) and the example robots driven hard, the short arm with
     a pin, and the starter driving over the hall's ramp hill and jump ramp (a slope is not leaning).
   - The rule itself: lying on its side, flying, or an arm lifting is not leaning; a short wobble is not enough.
   - Big air (the slow-motion "Vá!") needs air under every piece: a robot tipping over never counts (B-056: the old
     measure, from each piece's middle, rose as the pieces tipped), one dropped from high up has it (and is a flight once it is carried across: bigair.test.mjs). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { buildRobot } from '../../src/parts/build.js';
import { starterRobot } from '../../src/parts/starter.js';
import { createWorld, STEP } from '../../src/sim/world.js';
import { addRobot } from '../../src/sim/robot.js';
import { createLimbs, strain, STRAIN } from '../../src/sim/limbs.js';
import { createGrab } from '../../src/sim/grab.js';
import { lean, leanWhy, LEAN } from '../../src/sim/lean.js';
import { balanceOf } from '../../src/workshop/balance.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { AIR } from '../../src/sim/bigair.js';
import { BUILDS } from '../builds.mjs';

const AGAIN = 1800;                              // Hannes says the same line at most once in half a minute (steps)

/**
 * A heavy thing far out (weird is allowed): a Kraftservó on the brain's left ear holds a long arm with a Tröllahjól
 * bolted on its end (it spins in the air as he drives), the power pack on the brain's other ear. Lowered forward, the
 * load leans the 3-wheeler far over. (Not one of the example builds: its cables are not tidy enough for them.)
 */
const heavyArm = () => ({
  id: 'heavy-arm', v: 1, name: '',
  parts: [
    { n: 1, part: 'chassis-car3' },
    { n: 2, part: 'brain', on: [1, 'top'], turn: 0 },
    { n: 3, part: 'power-pack', on: [2, 'right'], turn: 0 },
    { n: 4, part: 'servo-strong', on: [2, 'left'], turn: 3 },
    { n: 5, part: 'arm-long', on: [4, 'horn'], turn: 0 },
    { n: 6, part: 'mover-wheel-monster', on: [5, 'end'], turn: 0 },
  ],
  wires: [1, 4, 6].map(to => ({ from: 3, to })),
});

/** The starter robot with another arm and tool, the tool turned a quarter (it closes left–right with the arm down). */
function armWith(arm, tool) {
  const data = starterRobot();
  data.parts[4].part = arm;
  Object.assign(data.parts[5], { part: tool, turn: 1 });
  return data;
}

/**
 * Robot `data` in physics (on a big floor, or the hall's shapes), settled, with grabbing and the lean watch as the
 * test hall runs it: drive(forward, turn) and arm(place, lifting) set what the buttons do from the next step on.
 * Returns { w, bot, limbs, grab, shoulder, run(seconds), add(kind, pos), said (the lean lines said, with why), most
 * (the most steps leaned in a row) }.
 */
async function rig(data, { statics = null, pos = [0, 0.05, 0], yaw = 0 } = {}) {
  const w = await createWorld();
  if (statics) w.addStatics(statics); else w.addFloor(400, 400);
  const built = buildRobot(data, () => assert.fail('nothing reported'));
  const bot = addRobot(w, built, { pos, yaw });
  const limbs = createLimbs(bot, built, STEP), toys = [];
  const grab = createGrab(w, bot, built, limbs, toys);
  const shoulder = limbs.joints.arm.find(j => j.lifts), arm = !!shoulder;
  const r = { w, bot, limbs, grab, shoulder, said: [], most: 0 };
  let tick = 0, count = 0, movedAt = -Infinity, saidAt = -Infinity, forward = 0, turn = 0, place = null, lifting = false;
  /** From now on the drive buttons say forward and turn (as the hall's buttons: −1 … 1, turning at half speed). */
  r.drive = (f, t = 0) => { forward = f; turn = t; bot.drive(f, t * 0.5, false); };
  /** From now on the arm walks to `to` (null: left where it is); lifting = he holds the arm-up button. */
  r.arm = (to, lift = false) => { place = to; lifting = lift; };
  /** Run `seconds` of physics: claw closed, arm towards its place, then the step, the grab and the lean watch. */
  r.run = seconds => {
    for (let i = 0; i < seconds / STEP; i++) {
      if (toys.length) limbs.reach('claw', 0);
      if (place !== null) limbs.reach('arm', place, shoulder.key);
      if (forward || turn) movedAt = tick;
      w.step();
      grab.step();
      tick++;
      count = lean(count, { tilt: bot.tilt(), lifting });
      r.most = Math.max(r.most, count);
      if (count !== LEAN.ticks || tick - saidAt < AGAIN) continue;
      saidAt = tick;                               // (Hannes says it at most once in half a minute)
      r.said.push(leanWhy({ moved: tick - movedAt < LEAN.moved, arm }));
    }
  };
  /** Put a toy of `kind` at pos. */
  r.add = (kind, at) => {
    const toy = { ...LAYOUT.toys.find(t => t.kind === kind), pos: at };
    toys.push({ toy, body: w.addLoose(toy) });
  };
  r.run(0.5);
  return r;
}

/** Robot r opens its tool, lowers its arm until the tool is `height` over the floor and returns that arm place. */
function lowerTo(r, height) {
  r.limbs.reach('claw', Infinity);
  let place = 0;
  while (place < r.shoulder.span && r.grab.tools[0].at.y > height) {
    place += 0.02;
    for (let i = 0; i < 0.35 / STEP; i++) { r.limbs.reach('arm', place, r.shoulder.key); r.limbs.reach('claw', Infinity); r.w.step(); r.grab.step(); }
  }
  return place;
}

/** Robot `data` picks up a toy of `kind` where its tool comes down (`height` over the floor); returns the rig, holding it. */
async function holding(data, kind, height) {
  const r = await rig(data), place = lowerTo(r, height), at = r.grab.tools[0].at;
  r.add(kind, [at.x, kind === 'crate' ? 1 : 1.5, at.z + (kind === 'crate' ? 0.1 : 0.2)]);
  r.arm(place);
  r.run(1.5);                                      // the claw closes on it (the rig keeps it closed)
  assert.ok(r.grab.tools[0].held >= 0, `the ${kind} is caught`);
  return r;
}

test('the rule: leaning far over on its wheels for half a second – not lying, flying, lifting or a short wobble', () => {
  const after = steps => steps.reduce((count, now) => lean(count, now), 0);
  const over = { tilt: Math.cos(35 * Math.PI / 180), lifting: false };
  assert.equal(after(Array(LEAN.ticks).fill(over)), LEAN.ticks, 'leaning 35° for half a second: speaks');
  assert.equal(after(Array(LEAN.ticks - 1).fill(over)), LEAN.ticks - 1, 'not before');
  assert.equal(after([...Array(10).fill(over), { ...over, tilt: 0.95 }, ...Array(10).fill(over)]), 10, 'a moment upright starts the count again');
  assert.equal(after(Array(100).fill({ ...over, tilt: Math.cos(20 * Math.PI / 180) })), 0, 'leaning 20°: never');
  assert.equal(after(Array(100).fill({ ...over, tilt: 0.1 })), 0, 'lying on its side is not leaning (the hall says how to stand up)');
  assert.equal(after(Array(100).fill({ ...over, tilt: null })), 0, 'nor flying (no piece touches the ground)');
  assert.equal(after(Array(100).fill({ ...over, lifting: true })), 0, 'nor an arm lifting ("too heavy" watches that)');
  assert.equal(leanWhy({ moved: true, arm: true }), 'leanFast', 'driven just now: too fast');
  assert.equal(leanWhy({ moved: false, arm: true }), 'leanFar', 'standing, with an arm: the weight is far out');
  assert.equal(leanWhy({ moved: false, arm: false }), 'tipsRest', 'standing, no arm: heavy on one side');
});

test('his case: a long arm holding a pin, driven fast and backed hard, leans far over – Hannes says why: too fast', async () => {
  const data = armWith('arm-long', 'claw');
  // why the old lines kept quiet: lifting the pin is no strain for the servo, and the weight view never says red
  const lift = await holding(data, 'pin', 2);
  let count = 0, most = 0, tilt = 1;
  lift.arm(0.6, true);
  for (let i = 0; i < 2 / STEP; i++) {
    lift.run(STEP);
    count = strain(count, { lifting: true, behind: lift.limbs.behind(lift.shoulder.key), up: lift.bot.tilt() });
    most = Math.max(most, count); tilt = Math.min(tilt, lift.bot.tilt());
  }
  const verdicts = (b => `${b.verdict}/${b.worst.verdict}`)(balanceOf(buildRobot(data, () => {})));
  console.log(`  lifting the pin: strained ${most} steps in a row, leaned at most ${(Math.acos(tilt) * 180 / Math.PI).toFixed(1)}°; weight view ${verdicts}`);
  assert.ok(most < STRAIN.ticks && lift.said.length === 0, 'the pin is no strain and the robot hardly leans while it lifts');
  assert.ok(!verdicts.includes('red'), 'and the weight view never says it tips as it stands (tipsRest)');
  lift.w.dispose();

  // his drive: the arm half out with the pin, full speed ahead, then full speed back
  const r = await holding(data, 'pin', 2);
  r.arm(0.6);
  r.run(2);
  r.drive(1);
  r.run(1.5);
  assert.deepEqual(r.said, [], 'driving straight ahead is fine');
  r.drive(-1);
  r.run(2);
  r.drive(0);
  r.run(1);
  console.log(`  backed hard: leaned over 25° for ${r.most} steps in a row; Hannes: ${r.said.join(', ') || 'nothing'}`);
  assert.deepEqual(r.said, ['leanFast'], '"Hann hallar!" once, then why: too fast for how high it is');
  assert.ok(r.grab.tools[0].held >= 0 && !r.bot.isWild(), 'the pin is still held');
  r.w.dispose();
});

test('a load far out, standing still: the long arm lowered forward with a crate leans the robot – the weight is far out', async () => {
  const r = await holding(armWith('arm-long', 'gripper'), 'crate', 1);
  r.arm(0, true);
  r.run(3);                                        // lifted (lifting: the "too heavy" watch's job, not this one)
  const lifted = r.said.length;
  r.arm(1.2);                                      // lowered forward again, the button for down
  r.run(3);
  console.log(`  lowered forward: leaned over 25° for ${r.most} steps in a row; Hannes: ${r.said.join(', ') || 'nothing'}`);
  assert.equal(lifted, 0, 'nothing from the lean watch while the arm lifts');
  assert.deepEqual(r.said, ['leanFar'], '"Hann hallar!", then why: the weight is far out');
  r.w.dispose();
  // a heavy wheel bolted on a long arm's end, lowered forward a little (the arm-down button held a moment)
  const heavy = await rig(heavyArm());
  heavy.arm(0.9);
  heavy.run(3);
  console.log(`  a heavy wheel on the long arm, lowered: leaned over 25° for ${heavy.most} steps; Hannes: ${heavy.said.join(', ') || 'nothing'}`);
  assert.deepEqual(heavy.said, ['leanFar'], 'the same with a heavy wheel on the end of the arm');
  heavy.w.dispose();
});

test('quiet when nothing is wrong: robots driven hard, the short arm with a pin, the ramps', async () => {
  const rough = async r => {
    for (const [f, t] of [[1, 0], [-1, 0], [1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [0, 0]]) { r.drive(f, t); r.run(1.2); }
  };
  const found = [];
  for (const [name, data] of [['starter', starterRobot()], ...['plateCar', 'car4', 'bigWheelCar', 'monsterCar', 'crane', 'armBoxCar', 'wristArm', 'strongArm', 'steadyCar', 'armourCar'].map(n => [n, BUILDS[n]()])]) {
    const r = await rig(data);
    await rough(r);
    found.push(`${name} ${r.most}`);
    assert.deepEqual(r.said, [], `${name} driven hard: nothing to say`);
    r.w.dispose();
  }
  const pin = await holding(armWith('arm-short', 'claw'), 'pin', 2);
  pin.arm(0.6);
  await rough(pin);
  found.push(`short arm + pin ${pin.most}`);
  assert.deepEqual(pin.said, [], 'the short arm with a pin: nothing to say');
  pin.w.dispose();
  // over the ramp hill (x 9 to 17, z 9 → −17) and the jump ramp (x 17.5 to 24.5, up to z 0.4, steeply down behind):
  // – fast it flies off the lip (in the air is not leaning). (Slower, the starter tips over the lip's steep back: a
  // real fall, and Hannes may say so.)
  for (const [name, x, speed] of [['hill', 13, 0.6], ['hill at full speed', 13, 1], ['jump ramp at full speed', 21, 1]]) {
    const r = await rig(starterRobot(), { statics: LAYOUT.statics, pos: [x, 0.05, 14], yaw: Math.PI });
    r.drive(speed);
    r.run(4);
    r.drive(0);
    r.run(1);
    found.push(`${name} ${r.most}`);
    assert.deepEqual(r.said, [], `over the ${name}: a slope is not leaning`);
    r.w.dispose();
  }
  console.log(`  most steps leaning over 25° in a row: ${found.join(', ')}`);
});

test('big air needs air under every piece: tipping over onto its nose never counts, a drop from high up does (B-056)', async () => {
  const w = await createWorld();
  w.addFloor(400, 400);
  const built = buildRobot(starterRobot(), () => assert.fail('nothing reported')), bot = addRobot(w, built, { pos: [0, 0.05, 0] });
  for (let i = 0; i < 0.5 / STEP; i++) w.step();
  const standing = bot.clearance();                          // (0: its wheels are on the floor)
  // a nudge tips it forward over its nose (4 radians a second: every piece turns about the line 2.5 ahead of it on
  // the floor) – it rears up its back, rocks on its nose and falls back onto its wheels; its nose never leaves the
  // floor (the old measure, from each piece's middle, rose 1 unit as the pieces tipped: "it flies!" for a second)
  for (const b of built.bodies) {
    const body = bot.body(b.key), { y, z } = body.translation();
    body.setAngvel({ x: 4, y: 0, z: 0 }, true);
    body.setLinvel({ x: 0, y: -4 * (z - 2.5), z: 4 * y }, true);
  }
  let air = 0, most = 0;
  for (let i = 0; i < 3 / STEP; i++) {
    w.step();
    air = bot.clearance() - standing > AIR.height ? air + 1 : 0;
    most = Math.max(most, air);
  }
  assert.ok(most < AIR.ticks, `tipping over, it is never "in the air" long enough for the slow motion (${most} steps)`);
  bot.reset([0, 4, 0], 0);                                   // let go 4 units up: real air under every piece
  air = 0;
  for (let i = 0; i < 1 / STEP; i++) { w.step(); air += bot.clearance() - standing > AIR.height ? 1 : 0; }
  assert.ok(air >= AIR.ticks, `dropped, it is in the air for ${air} steps – long enough for the slow motion`);
  assert.ok(Math.abs(bot.clearance() - standing) < 0.1, 'and lands on its wheels');
  w.dispose();
});
