/* Tests for the Lyftigaffall, the lifting fork (src/parts/tool.js, src/sim/grab.js forks), in headless physics.
   - Its hinge hangs it level: lowered to the floor and lifted high, its tines stay flat.
   - It is placed plumb (src/parts/robot.js plumbTurn): in the workshop's pose, drawn and in the physics' shapes, its tines
     are level whichever way the arm it hangs on points and on a car's front – and the physics, started from that pose,
     doesn't swing.
   - A child's crate job, played the way he would with the buttons: arm down, drive at a hall crate by eye (off to one
     side, or at an angle), stop when the tips reach it, hold arm-up a moment, drive 5 squares on to another crate,
     steer till the load is over it, hold arm-down until it rests, back away. The crate must be lifted clear of the
     floor, carried there, and end up standing on the other crate – in at least 2 of the 3 tries.
   - The same moves give the same result (replays). Weird builds (a fork on the head, two forks, one on the car's
     front) drive and swing their arm without anything going wild. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3, Quaternion } from 'three/webgpu';
import '../../src/parts/index.js';
import { buildRobot } from '../../src/parts/build.js';
import { createWorld, STEP } from '../../src/sim/world.js';
import { addRobot } from '../../src/sim/robot.js';
import { createLimbs } from '../../src/sim/limbs.js';
import { createGrab } from '../../src/sim/grab.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { BUILDS, forkOn } from '../builds.mjs';
import { starterRobot } from '../../src/parts/starter.js';
import { CHECKS } from '../fuzz.mjs';

const CRATE = LAYOUT.toys.find(t => t.kind === 'crate');
const SQUARE = 2;                                            // units in a floor square

/**
 * The fork robot `data` on a big floor with crates at `crates` ([x, z, yaw] each) and the grab help, settled (its fork
 * has swung down from how it was built). Returns { w, bot, limbs, arm (its servo), hanger (the fork's body), boxes
 * (the crates' bodies), run(seconds, each) }.
 */
async function yard(data, crates) {
  const w = await createWorld();
  w.addFloor(400, 400);
  const built = buildRobot(data, () => assert.fail('nothing reported'));
  const bot = addRobot(w, built, { pos: [0, 0.05, 0] });
  const limbs = createLimbs(bot, built, STEP);
  const boxes = crates.map(([x, z, yaw]) => w.addLoose({ ...CRATE, pos: [x, 1, z], yaw }));
  const grab = createGrab(w, bot, built, limbs, boxes.map(body => ({ toy: CRATE, body })));
  /** Run `seconds` of physics, calling each(i) before step i, the grab help after every step. */
  const run = (seconds, each) => { for (let i = 0; i < seconds / STEP; i++) { each?.(i); w.step(); bot.remember(); grab.step(); } };
  run(2);
  const n = built.parts.find(p => p.def.id === 'lifter-fork').n;
  return { w, bot, limbs, arm: limbs.joints.arm[0], hanger: bot.body(`${n}:hanger`), boxes, run };
}

/** How far the fork's tines lean (radians; 0 = flat): the first tine shape's long way against the floor. */
function lean(hanger) {
  const r = hanger.collider(2).rotation(), along = new Vector3(0, 0, 1).applyQuaternion(new Quaternion(r.x, r.y, r.z, r.w));
  return Math.abs(Math.asin(along.y));
}

/** The robot's heading (radians about up; 0 = +z). */
function heading(bot) {
  const r = bot.main.rotation();
  return Math.atan2(2 * (r.w * r.y + r.x * r.z), 1 - 2 * (r.x * r.x + r.y * r.y));
}

/**
 * One drive step steering the fork towards point (x, z) the way a child does by eye: turn while it points well off,
 * else drive on (slower when near). `pace` = the drive's share of full speed.
 */
function steer(r, x, z, pace) {
  const k = r.hanger.translation(), gap = Math.atan2(x - k.x, z - k.z) - heading(r.bot), off = Math.atan2(Math.sin(gap), Math.cos(gap));
  r.bot.drive(Math.abs(off) > 0.25 ? 0 : pace, Math.max(-0.5, Math.min(0.5, off * 1.5)));
}

/**
 * The crate job (see the top of this file) for the fork robot, crate A at [x, z, yaw] and crate B 5 squares further on.
 * Returns { lifted (how high A's bottom rose off the floor while carried), carried (how far A went), stacked (A ends
 * standing on B), wild }.
 */
async function crateJob([x, z, yaw]) {
  const b = [2.7, z + 1 + 5 * SQUARE + 2];
  const r = await yard(BUILDS.forkArm(), [[x, z, yaw], [b[0], b[1], 0]]);
  const [a, other] = r.boxes, key = r.arm.key;
  r.run(1.5, () => r.limbs.reach('arm', 'floor', key));                      // arm down (the button stops at the floor)
  for (let i = 0; i < 300; i++) {                                            // drive at it until the tips reach it
    const k = r.hanger.translation(), c = a.translation();
    if (Math.hypot(c.x - k.x, c.z - k.z) < 2.1) break;
    r.run(STEP, () => { r.limbs.reach('arm', 'floor', key); steer(r, c.x, c.z, 0.3); });
  }
  r.bot.drive(0, 0);
  r.run(0.3);
  const start = a.translation().z;
  r.run(0.5, () => r.limbs.reach('arm', 0, key));                           // arm-up held half a second …
  r.run(0.5);
  let lifted = a.translation().y - 1;
  for (let i = 0; i < 900; i++) {                                            // … and on to the other crate
    const c = a.translation(), o = other.translation();
    if (Math.hypot(o.x - c.x, o.z - c.z) < 0.3) break;
    lifted = Math.min(lifted, c.y - 1);
    r.run(STEP, () => steer(r, o.x + r.hanger.translation().x - c.x, o.z + r.hanger.translation().z - c.z, Math.min(0.3, Math.hypot(o.x - c.x, o.z - c.z) / 6)));
  }
  r.bot.drive(0, 0);
  r.run(0.5);
  const carried = a.translation().z - start;
  for (let i = 0; i < 240 && r.limbs.behind(key) > -0.04; i++) r.run(STEP, () => r.limbs.reach('arm', 'floor', key));   // arm-down until it rests …
  r.run(0.3, () => r.limbs.reach('arm', 'floor', key));                     // … and a little longer: he lets go late
  r.run(0.5);
  r.run(1.5, () => r.bot.drive(-0.5, 0));                                    // back away
  r.bot.drive(0, 0);
  r.run(1.5);
  const c = a.translation(), o = other.translation(), q = a.rotation();
  const stacked = Math.abs(c.y - o.y - 2) < 0.15 && Math.hypot(c.x - o.x, c.z - o.z) < 0.9 && Math.abs(q.x) < 0.1 && Math.abs(q.z) < 0.1;
  const wild = r.bot.isWild();
  r.w.dispose();
  return { lifted, carried, stacked, wild, end: [c.x, c.y, c.z] };
}

test('the fork hangs level: flat on the floor and lifted high, whichever way the arm points', async () => {
  const r = await yard(BUILDS.forkArm(), []);
  for (const place of ['floor', 1.2, 0.8, 0.4]) {
    r.run(3, () => r.limbs.reach('arm', place, r.arm.key));
    assert.ok(lean(r.hanger) < 0.08, `arm at ${place}: the tines lean ${lean(r.hanger).toFixed(2)} rad`);
  }
  r.run(3, () => r.limbs.reach('arm', 'floor', r.arm.key));
  const low = r.hanger.collider(2).translation().y;
  assert.ok(low < 0.35, `arm-down puts the tines on the floor (their middle ${low.toFixed(2)} up)`);
  r.w.dispose();
});

/** The robots with a fork on a horizontal hinge: on the arm (the arm turned each of four ways) and on the car's front. */
function forkBuilds() {
  const arms = [0, 1, 2, 3].map(turn => {
    const r = BUILDS.forkArm();
    r.parts.find(p => p.part === 'arm-short').turn = turn;
    return [`arm turned ${turn}`, r];
  });
  return [...arms, ['car front', forkOn(starterRobot(), 'fork-car', [1, 'front'], 0)]];
}

test('the fork is placed plumb: tines level (2 degrees) on the arm turned any way and on a car\'s front, drawn where it is placed', () => {
  for (const [name, data] of forkBuilds()) {
    const built = buildRobot(data, () => assert.fail('nothing reported'));
    const body = built.bodies.find(b => b.joint?.link.joint === 'hang');
    assert.ok(Math.abs(body.joint.axis.y) < 0.01, `${name}: the hinge lies level`);
    const tine = body.colliders[2], q = new Quaternion().setFromRotationMatrix(body.frame.clone().multiply(tine.matrix));
    const lean = Math.asin(new Vector3(0, 0, 1).applyQuaternion(q).y) * 180 / Math.PI;
    assert.ok(Math.abs(lean) < 2, `${name}: the tines lean ${lean.toFixed(1)} degrees`);
    assert.deepEqual([...CHECKS.drawn(built), ...CHECKS.solid(built)], [], name);
  }
});

test('started from that pose the fork doesn\'t swing: under 2 degrees in the first second', async () => {
  for (const [name, data] of forkBuilds()) {
    const w = await createWorld();
    w.addFloor(400, 400);
    const bot = addRobot(w, buildRobot(data, () => assert.fail('nothing reported')), { pos: [0, 0.05, 0] });
    const hanger = bot.body(`${data.parts.find(p => p.part === 'lifter-fork').n}:hanger`), start = lean(hanger);
    let most = 0;
    for (let i = 0; i < 1 / STEP; i++) { w.step(); most = Math.max(most, Math.abs(lean(hanger) - start)); }
    assert.ok(most < 0.035, `${name}: the fork swung ${(most * 180 / Math.PI).toFixed(1)} degrees`);
    w.dispose();
  }
});

test('a child\'s crate job: lift a hall crate from 3 imperfect approaches, carry it 5 squares, stack it on another (2 of 3)', async () => {
  // [x, z, yaw] of crate A: the fork is at x ≈ 2.7 – off to one side, turned, and off to the other side and turned
  const tries = [[3.3, 8, 0], [2.4, 8, 0.4], [2.1, 9, -0.25]];
  const results = [];
  for (const t of tries) results.push(await crateJob(t));
  console.log(`  ${results.map((s, i) => `try ${i + 1}: lifted ${s.lifted.toFixed(2)}, carried ${s.carried.toFixed(1)}, ${s.stacked ? "stacked" : "not stacked"} ${s.end.map(v => v.toFixed(2))}`).join('; ')}`);
  for (const s of results) assert.ok(!s.wild, 'nothing goes wild');
  const good = results.filter(s => s.lifted > 0.5 && s.carried > 5 * SQUARE && s.stacked);
  assert.ok(good.length >= 2, `lifted clear, carried 5 squares and stacked in ${good.length} of 3`);
});

test('the same moves give the same crate job', async () => {
  const one = await crateJob([3.3, 8, 0]), two = await crateJob([3.3, 8, 0]);
  assert.deepEqual(two.end, one.end);
});

test('weird forks: on the head, two at once, one on the car\'s front – driving and swinging the arm, nothing goes wild', async () => {
  const weird = {
    head: forkOn(starterRobot(), 'fork-head', [2, 'top'], 0),
    two: forkOn(forkOn(starterRobot(), 'two-forks', [5, 'end'], 1), 'two-forks', [1, 'front'], 0),
    front: forkOn(starterRobot(), 'fork-car', [1, 'front'], 0),
  };
  for (const [name, data] of Object.entries(weird)) {
    const r = await yard(data, [[2.7, 8, 0]]);
    const key = r.arm.key;
    r.run(2, i => { r.bot.drive(i < 60 ? 1 : -1, 0); r.limbs.reach('arm', i < 60 ? 'floor' : 0, key); });
    r.run(2, i => { r.bot.drive(0, i < 60 ? 1 : -1); r.limbs.reach('arm', i < 60 ? 0 : 'floor', key); });
    assert.ok(!r.bot.isWild(), name);
    r.w.dispose();
  }
});
