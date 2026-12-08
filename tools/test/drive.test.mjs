/* Unit tests for how the starter robot's wheel motors feel (src/sim/robot.js): the gearboxes take the wheels to a new
   speed smoothly, so a full-throttle start or stop with the drive buttons keeps the robot flat and straight (B-010),
   and a stopped wheel holds, so a robot parked on a slope stays where it is (B-009) and a heavy one stops and stays put (B-066);
   whatever he piles on it, a robot he has stopped never creeps on its own and falls asleep (B-066 left). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from 'three/webgpu';
import { starterRig, turnBetween, apart } from './rig.mjs';
import { LAYOUT } from '../../src/scenes/hall.js';
import { STEP } from '../../src/sim/world.js';
import { starterRobot } from '../../src/parts/starter.js';
import { buildRobot } from '../../src/parts/build.js';
import { heavyRounds } from '../../src/sim/robot.js';
import { BUILDS } from '../builds.mjs';
import { EXAMPLES } from '../../src/learn/stage.js';

/** Run the rig's physics for `seconds` with the drive buttons held at (forward, turn); each(pose) after every step. */
function hold(s, seconds, forward, turn, each) {
  s.bot.drive(forward, turn);
  for (let i = 0; i < seconds / STEP; i++) { s.w.step(); each(s.pose()); }
}

test('a full-throttle start stays flat, and a stop from top speed stays flat and straight (forward and back)', async () => {
  for (const way of [1, -1]) {
    const s = await starterRig(), start = s.pose();
    let tilt = 0;
    hold(s, 1.5, way, 0, p => { tilt = Math.max(tilt, Math.abs(p.pitch)); });
    const going = s.pose(), went = apart(start, going);
    let braking = 0;
    hold(s, 1.5, 0, 0, p => { braking = Math.max(braking, Math.abs(p.pitch)); });
    const end = s.pose(), swerve = turnBetween(going.heading, end.heading);
    console.log(`  ${way > 0 ? 'forward' : 'back'}: ${went.toFixed(1)} units in 1.5 s, tilted ${tilt.toFixed(1)}° starting and ${braking.toFixed(1)}° stopping, swerved ${swerve.toFixed(2)}° stopping in ${apart(going, end).toFixed(1)} units`);
    assert.ok(tilt < 5, `no wheelie when it sets off (tilted ${tilt.toFixed(1)}°)`);
    assert.ok(went > 12, `and it is quick (${went.toFixed(1)} units in 1.5 s)`);
    assert.ok(braking < 5 && Math.abs(swerve) < 2, `it stops flat (${braking.toFixed(1)}°) and straight (${swerve.toFixed(2)}°)`);
    assert.ok(apart(going, end) < 5, 'within about two squares');
    s.w.dispose();
  }
});

test('parked on the hall ramp the robot stays put: after a program, after the buttons, put down facing down', async () => {
  const forward = squares => [{ b: 'forward', squares }];
  const parks = [
    { name: 'up the front slope (program)', pos: [13, 0.05, 12], yaw: Math.PI, drive: s => s.run(forward(3)) },
    { name: 'up the back slope (program)', pos: [13, 0.05, -20], yaw: 0, drive: s => s.run(forward(3)) },
    { name: 'put down on the front slope, facing down', pos: [13, 1.3, 4], yaw: 0, drive: s => s.still(1) },
    { name: 'up the front slope (buttons)', pos: [13, 0.05, 12], yaw: Math.PI, drive: s => { hold(s, 0.8, 1, 0, () => {}); hold(s, 1.5, 0, 0, () => {}); } },
  ];
  for (const park of parks) {
    const s = await starterRig({ statics: LAYOUT.statics, pos: park.pos, yaw: park.yaw });
    park.drive(s);
    const parked = s.pose();
    s.still(5);
    const crept = apart(parked, s.pose());
    console.log(`  ${park.name}: parked ${parked.y.toFixed(2)} high, crept ${crept.toFixed(4)} units in 5 s`);
    assert.ok(parked.y > 0.3, `${park.name}: it is on the slope (${parked.y.toFixed(2)} high)`);
    assert.ok(crept < 0.05, `${park.name}: it stays put (crept ${crept.toFixed(4)} units in 5 s)`);
    assert.ok(s.bot.main.isSleeping(), `${park.name}: and falls asleep (the picture may rest)`);
    s.w.dispose();
  }
});

test('a heavy robot stops and stays put on a flat floor: the starter with four Lóð, and with six, after the buttons forward and back (B-066)', async () => {
  const lod = (n, on) => ({ n, part: 'ballast', on, turn: 0 });
  const four = ['top-front-left', 'top-front-right', 'top-back-left', 'top-back-right'].map((k, i) => lod(20 + i, [1, k]));
  const loaded = extra => () => { const d = starterRobot(); d.parts.push(...extra); return d; };
  const robots = { 'plain starter': loaded([]), 'starter + 4 Lóð': loaded(four), 'starter + 6 Lóð': loaded([...four, lod(24, [20, 'top']), lod(25, [21, 'top'])]) };
  for (const [name, make] of Object.entries(robots)) for (const way of [1, -1]) {
    const s = await starterRig({ data: make() });
    hold(s, 1, way, 0, () => {});
    hold(s, 3, 0, 0, () => {});
    const stopped = s.pose();
    s.still(8);
    const crept = apart(stopped, s.pose());
    console.log(`  ${name}, ${way > 0 ? 'forward' : 'back'}: crept ${crept.toFixed(4)} units in 8 s`);
    assert.ok(crept < 0.05, `${name}: it stays where it stopped (crept ${crept.toFixed(4)} units in 8 s)`);
    assert.ok(s.bot.main.isSleeping(), `${name}: and falls asleep`);
    s.w.dispose();
  }
});

/** The starter with one Lóð on its head (a body that weighs a few wheels: it used to creep for ever once stopped). */
const lodOnHead = () => { const d = starterRobot(); d.parts.push({ n: 20, part: 'ballast', on: [2, 'top'], turn: 0 }); return d; };

test('a stopped robot stays put and falls asleep, whatever is piled on it: a Lóð on the head, Hannes the thrower, a full brain, the tower cars (B-066 left)', async () => {
  const robots = { 'starter + Lóð on its head': lodOnHead, 'the thrower': EXAMPLES.thrower, 'full brain': BUILDS.fullBrain, 'the tower car': EXAMPLES.tower, 'the wide tower car': EXAMPLES.towerWide };
  for (const [name, make] of Object.entries(robots)) for (const way of [1, -1]) {
    const s = await starterRig({ data: make() });
    hold(s, 1, way, 0, () => {});
    hold(s, 7, 0, 0, () => {});                      // (stops in a second or two, asleep three seconds after)
    const stopped = s.pose();
    s.still(5);
    const crept = apart(stopped, s.pose());
    console.log(`  ${name}, ${way > 0 ? 'forward' : 'back'}: crept ${crept.toFixed(4)} units in 5 s`);
    assert.ok(crept < 0.05, `${name}: it stays where it stopped (crept ${crept.toFixed(4)} units in 5 s)`);
    assert.ok(s.bot.main.isSleeping(), `${name}: and falls asleep`);
    s.w.dispose();
  }
});

test('a Lóð on the head, driven up the hall ramp and stopped: it stays put on the slope and falls asleep', async () => {
  const s = await starterRig({ data: lodOnHead(), statics: LAYOUT.statics, pos: [13, 0.05, 12], yaw: Math.PI });
  s.run([{ b: 'forward', squares: 3 }]);
  s.still(6);                                            // (it settles: asleep after about 3 seconds)
  const parked = s.pose();
  s.still(5);
  const crept = apart(parked, s.pose());
  console.log(`  up the front slope: crept ${crept.toFixed(4)} units in 5 s`);
  assert.ok(parked.y > 0.3 && crept < 0.05, `on the slope, it stays put (crept ${crept.toFixed(4)} units in 5 s)`);
  assert.ok(s.bot.main.isSleeping(), 'and falls asleep');
  s.w.dispose();
});

test('only a robot much heavier than its wheels gets extra solver rounds (the ready robots are solved as before)', () => {
  const rounds = data => heavyRounds(buildRobot(data, () => {}));
  assert.equal(rounds(starterRobot()), 0, 'the starter: none');
  assert.equal(rounds(BUILDS.car4()), 0, 'a ready 4-wheeler: none');
  const four = ['top-front-left', 'top-front-right', 'top-back-left', 'top-back-right'].map((k, i) => ({ n: 20 + i, part: 'ballast', on: [1, k], turn: 0 }));
  const d = starterRobot(); d.parts.push(...four);
  assert.ok(rounds(d) >= 4, `the starter with four Lóð: ${rounds(d)} more rounds`);
  assert.equal(heavyRounds(buildRobot(BUILDS.freeCart(), () => {})), 0, 'a cart with no motor wheel: none');
});

/** Lay robot `data` on the floor tipped by `pitch` (π = on its back, π/2 = on its nose), dropped from a little way up, and let it settle for `seconds`. */
async function layTipped(data, pitch, seconds) {
  const s = await starterRig({ data });
  const low = () => Math.min(...s.built.bodies.map(b => s.bot.body(b.key).translation().y));
  s.bot.reset([0, 6, 0], 0.7, pitch);
  s.bot.reset([0, 6 - low() + 1.5, 0], 0.7, pitch);
  s.still(seconds);
  return s;
}

test('a robot lying on its back or its nose lies still and falls asleep: the claw fingers no longer rattle under its weight (B-090)', async () => {
  const robots = { starter: starterRobot, 'tentacle claw': BUILDS.tentacleClaw, 'strong arm': BUILDS.strongArm, crane: BUILDS.crane, 'arm box car': BUILDS.armBoxCar,
    'wrist arm': BUILDS.wristArm, 'full brain': BUILDS.fullBrain, 'thrower car': BUILDS.throwerCar };
  const poses = { 'on its back': Math.PI, 'leaning back': Math.PI * 0.8, 'on its nose': Math.PI / 2 };
  let awake = 0;
  for (const [name, make] of Object.entries(robots)) for (const [how, pitch] of Object.entries(poses)) {
    const s = await layTipped(make(), pitch, 15);
    const lying = s.pose();
    s.still(10);
    const crept = apart(lying, s.pose());
    if (!s.bot.main.isSleeping() || crept > 0.01) { awake++; console.log(`  ${name} ${how}: crept ${crept.toFixed(3)} units in 10 s, asleep: ${s.bot.main.isSleeping()}`); }
    s.w.dispose();
  }
  assert.equal(awake, 0, `${awake} of ${Object.keys(robots).length * Object.keys(poses).length} tipped robots still moved or stayed awake`);
});

test('a robot asleep on its back wakes the moment he moves the claw or drives, as before', async () => {
  for (const wake of [s => s.bot.aim('6:fingerL', 0.5), s => s.bot.drive(1, 0)]) {
    const s = await layTipped(starterRobot(), Math.PI, 15);
    assert.ok(s.bot.main.isSleeping(), 'it lies asleep');
    wake(s);
    s.still(0.2);
    assert.ok(!s.bot.main.isSleeping(), 'and wakes for the button');
    s.w.dispose();
  }
});

/**
 * Tip robot `data` over onto its side by `deg` degrees (about its own forward line, as when it topples off a ramp edge or a
 * crate: not dropped from high up), just above the floor, and let it fall and settle for `seconds`. Returns the rig.
 */
async function layOnSide(data, deg, seconds) {
  const s = await starterRig({ data });
  s.bot.reset([0, 4, 0], 0.7, 0);
  const bodies = s.built.bodies.map(b => s.bot.body(b.key));
  const c = s.bot.main.translation(), mid = new Vector3(c.x, c.y, c.z);
  const turn = new Quaternion().setFromAxisAngle(new Vector3(Math.sin(0.7), 0, Math.cos(0.7)), deg * Math.PI / 180);
  const moved = bodies.map(b => {
    const t = b.translation(), r = b.rotation();
    return [new Vector3(t.x, t.y, t.z).sub(mid).applyQuaternion(turn).add(mid), turn.clone().multiply(new Quaternion(r.x, r.y, r.z, r.w))];
  });
  const lift = 1.3 - Math.min(...moved.map(([p]) => p.y));         // its lowest piece 1.3 above the floor
  bodies.forEach((b, i) => { moved[i][0].y += lift; b.setTranslation(moved[i][0], true); b.setRotation(moved[i][1], true); });
  s.still(seconds);
  return s;
}

/** The fastest any piece of the rig's robot moves, and turns against the main body, over the next `seconds` (units and radians a second). */
function shaking(s, seconds) {
  const bodies = s.built.bodies.map(b => s.bot.body(b.key));
  let move = 0, turn = 0;
  for (let i = 0; i < seconds / STEP; i++) {
    s.still(STEP);
    const m = s.bot.main.angvel();
    for (const b of bodies) {
      const v = b.linvel(), a = b.angvel();
      move = Math.max(move, Math.hypot(v.x, v.y, v.z));
      turn = Math.max(turn, Math.hypot(a.x - m.x, a.y - m.y, a.z - m.z));
    }
  }
  return { move, turn };
}

test('a robot tipped onto its side lies still like a toy and does not flop about: the claw fingers settle under its weight (B-090, owner 8 Dec)', async () => {
  const cases = [['starter', starterRobot, 70], ['starter', starterRobot, -95], ['thrower car', BUILDS.throwerCar, 95], ['thrower car', BUILDS.throwerCar, 120],
    ['pen car', BUILDS.penCar, -95], ['tentacle claw', BUILDS.tentacleClaw, -95], ['wheel on the head', BUILDS.wheelHead, 95], ['steady car', BUILDS.steadyCar, 95]];
  const flopping = [];
  for (const [name, make, deg] of cases) {
    const s = await layOnSide(make(), deg, 8);
    const { move, turn } = shaking(s, 3);
    if (!s.bot.main.isSleeping() || move > 0.05 || turn > 0.3) flopping.push(`${name} ${deg}°: up to ${move.toFixed(2)} units/s, parts turning ${turn.toFixed(2)} rad/s, asleep ${s.bot.main.isSleeping()}`);
    s.w.dispose();
  }
  assert.deepEqual(flopping, [], 'every tipped robot is quiet 8 s after it fell, and asleep');
});

test('a robot asleep on its side wakes for the claw and the arrow (the fix must not make it deaf)', async () => {
  for (const wake of [s => s.bot.aim('6:fingerL', 0.5), s => s.bot.drive(1, 0)]) {
    const s = await layOnSide(starterRobot(), 95, 8);
    assert.ok(s.bot.main.isSleeping(), 'it lies asleep');
    wake(s);
    s.still(0.2);
    assert.ok(!s.bot.main.isSleeping(), 'and wakes for the button');
    s.w.dispose();
  }
});
