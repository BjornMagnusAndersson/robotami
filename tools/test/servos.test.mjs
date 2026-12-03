/* Unit tests for steering servos one at a time (D-062, src/sim/limbs.js): every servo goes through its whole limits
   from the pose it was built in, "up" is where its load is highest, servos are numbered by part, and the arm buttons
   move only the picked one. Then a wrist robot (a servo on the arm's end with the claw on its disk, as the owner
   built it) in headless physics: the arm reaches the floor, the wrist turns a quarter turn either way, and the whole
   job – a bowling pin lying the wrong way picked up off the floor – works. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import '../../src/parts/index.js';
import { buildRobot } from '../../src/parts/build.js';
import { starterRobot } from '../../src/parts/starter.js';
import { createWorld, STEP } from '../../src/sim/world.js';
import { addRobot, lowPoint } from '../../src/sim/robot.js';
import { createLimbs, ARM } from '../../src/sim/limbs.js';
import { servoColor } from '../../src/gfx/paint.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { BUILDS } from '../builds.mjs';
import { ROBOTS } from './robots.mjs';

const QUARTER = Math.PI / 2, SWING = Math.PI * 0.75;

/** The starter robot with a second servo on the arm's end and the claw on its disk: a wrist. */
function wristRobot() {
  const r = starterRobot();
  return {
    ...r, id: 'wrist',
    parts: [...r.parts.slice(0, 5), { n: 6, part: 'servo-disk', on: [5, 'end'], turn: 0 }, { n: 7, part: 'claw', on: [6, 'disk'], turn: 0 }],
    wires: [{ from: 3, to: 1 }, { from: 3, to: 4 }, { from: 3, to: 6 }, { from: 3, to: 7 }],
  };
}

/** The arm joints of a robot (no physics: the joints only remember where they were told to go). */
function armOf(data) {
  const aimed = new Map();
  const limbs = createLimbs({ aim: (key, angle) => aimed.set(key, angle), gain: () => 1 }, buildRobot(data, () => {}), STEP);
  return { limbs, aimed, arm: limbs.joints.arm };
}

test('up and down from the built pose: the starter arm goes from straight up down forward, through the whole limits', () => {
  const [s] = armOf(starterRobot()).arm;
  assert.ok(Math.abs(s.from) < 1e-9 && s.dir === 1 && Math.abs(s.span - SWING) < 1e-9, `up = straight up, down = forward to the limit (${s.from}, ${s.dir}, ${s.span})`);
  assert.ok(s.lifts && s.home === 0, 'it lifts, and is built up');
  // an arm on a servo on the robot's front pointing forward: up is straight up, down straight down – both ways from how it was built
  const front = { id: 'f', parts: [{ n: 1, part: 'chassis-box' }, { n: 2, part: 'servo-disk', on: [1, 'left'], turn: 0 }, { n: 3, part: 'arm-short', on: [2, 'horn'], turn: 0 }], wires: [] };
  const [f] = armOf(front).arm;
  const up = f.from, down = f.from + f.dir * f.span;
  assert.ok(Math.abs(Math.abs(up) - QUARTER) < 1e-6 && Math.abs(down + up) < 1e-6, `a quarter turn up and a quarter turn down (${up.toFixed(3)} → ${down.toFixed(3)})`);
  assert.ok(f.home > 1.5 && f.home < f.span - 1.5, 'built half way between');
  // a turntable and a wrist built upright lift nothing: limit to limit
  const crane = armOf(BUILDS.crane()).arm, wrist = armOf(wristRobot()).arm;
  for (const j of [crane[0], wrist[1]]) {
    assert.ok(!j.lifts && Math.abs(j.span - (j.key === '2:table' ? Math.PI : 2 * SWING)) < 1e-9, `${j.key} lifts nothing and turns limit to limit`);
  }
});

test('servos are numbered by part, each with its own colour; the buttons move only the picked one, a program every one that lifts', () => {
  const { limbs, aimed, arm } = armOf(wristRobot());
  assert.deepEqual(arm.map(j => j.key), ['4:disk', '6:disk'], 'servo 1 = the shoulder, servo 2 = the wrist');
  const colours = [1, 2, 3, 4, 5, 6].map(servoColor);
  assert.equal(new Set(colours).size, 6, 'six servos, six colours');
  assert.equal(servoColor(7), servoColor(1), 'then the colours come round again');
  for (let i = 0; i < 200; i++) limbs.reach('arm', Infinity, '6:disk');
  assert.ok(!aimed.has('4:disk'), 'the shoulder was not told anything');
  assert.ok(Math.abs(aimed.get('6:disk') + SWING) < 1e-9, `the wrist went all the way (${aimed.get('6:disk')})`);
  for (let i = 0; i < 200; i++) limbs.reach('arm', ARM.down);
  assert.ok(Math.abs(aimed.get('4:disk') - ARM.down) < 1e-9, 'a program\'s "arm down" puts the shoulder a quarter turn forward');
  assert.ok(Math.abs(aimed.get('6:disk')) < 1e-9, 'and the wrist, which lifts nothing, back to how it was built');
});

test('the floor place: where each robot\'s arm brings its tool down to the floor – a longer arm gets there sooner', () => {
  const [starter] = armOf(starterRobot()).arm, [long] = armOf(ROBOTS.longArm()).arm;
  console.log(`  floor place: starter ${starter.floor.toFixed(2)} rad from up, long arm ${long.floor.toFixed(2)} (all the way down: ${starter.span.toFixed(2)})`);
  assert.ok(starter.floor > ARM.down && starter.floor < starter.span, 'the starter\'s claw meets the floor past "down", before the end of its way');
  assert.ok(long.floor < starter.floor, 'the long arm meets it sooner');
  const { limbs, aimed, arm: [table] } = armOf(BUILDS.crane());
  assert.equal(table.floor, Infinity, 'a turntable lifts nothing: it has no floor place…');
  for (let i = 0; i < 200; i++) limbs.reach('arm', 'floor');
  assert.ok(!aimed.has(table.key), '…and "arm to the floor" leaves it as it was built');
});

/**
 * His wrist robot on a big floor, settled. Returns { w, bot, limbs, run(seconds, each), angle(key), at(key), tipY() }:
 * angle = how far a body has turned against its parent about its joint axis, tipY = how low the claw's fingers reach.
 */
async function wristRig() {
  const w = await createWorld();
  w.addFloor(200, 200);
  const built = buildRobot(wristRobot(), () => assert.fail('nothing reported'));
  const bot = addRobot(w, built, { pos: [0, 0.05, 0] });
  const limbs = createLimbs(bot, built, STEP);
  /** Run `seconds` of physics, calling each() before every step. */
  const run = (seconds, each) => { for (let i = 0; i < seconds / STEP; i++) { each?.(); w.step(); bot.remember(); } };
  /** How far body `key` has turned against its parent. */
  function angle(key) {
    bot.sync(1);
    const b = built.bodies.find(x => x.key === key), parent = built.bodies.find(x => x.key === b.parent);
    const rel = parent.node.quaternion.clone().invert().multiply(b.node.quaternion);
    return 2 * Math.atan2(new Vector3(rel.x, rel.y, rel.z).dot(b.joint.axis), rel.w);
  }
  /** Where body `key` is now. */
  const at = key => new Vector3().copy(bot.body(key).translation());
  /** The lowest point of the claw's fingers. */
  function tipY() {
    let low = Infinity;
    const m = new Matrix4();
    for (const key of ['7:fingerL', '7:fingerR']) {
      const body = bot.body(key), t = body.translation(), r = body.rotation();
      const pose = m.compose(new Vector3(t.x, t.y, t.z), new Quaternion(r.x, r.y, r.z, r.w), new Vector3(1, 1, 1));
      for (const c of built.bodies.find(b => b.key === key).colliders) low = Math.min(low, lowPoint(c, pose.clone().multiply(c.matrix)));
    }
    return low;
  }
  run(0.5);
  return { w, bot, limbs, run, angle, at, tipY };
}

test('the wrist robot: servo 1 lowers the claw to the floor, servo 2 turns it a quarter turn either way', async () => {
  const r = await wristRig(), [shoulder, wrist] = r.limbs.joints.arm;
  r.run(2.5, () => r.limbs.reach('arm', Infinity, shoulder.key));
  const low = r.tipY();
  console.log(`  arm down: shoulder at ${r.angle(shoulder.key).toFixed(2)} rad, the claw's fingers reach down to ${low.toFixed(2)} units`);
  assert.ok(low < 0.25, `the claw reaches the floor (${low.toFixed(2)})`);
  r.run(2.5, () => r.limbs.reach('arm', 0, shoulder.key));
  for (const turn of [QUARTER, -QUARTER]) {
    r.run(2, () => r.limbs.reach('arm', wrist.home + turn * wrist.dir, wrist.key));
    console.log(`  wrist told ${turn.toFixed(2)}: at ${r.angle(wrist.key).toFixed(3)} rad`);
    assert.ok(Math.abs(r.angle(wrist.key) - turn) < 0.05, `the wrist turned a quarter turn (${r.angle(wrist.key).toFixed(3)})`);
  }
  assert.ok(Math.abs(r.angle(shoulder.key)) < 0.05, 'the arm stayed up while the wrist turned');
  assert.ok(!r.bot.isWild());
  r.w.dispose();
});

test('the wrist robot picks up a bowling pin lying the wrong way: down, a quarter turn, grab, lift – and holds it', async () => {
  const r = await wristRig(), [shoulder, wrist] = r.limbs.joints.arm;
  // with the arm up: claw open, the wrist a quarter turn (the fingers now close across the robot's front, left–right)
  r.run(2, () => { r.limbs.reach('claw', Infinity); r.limbs.reach('arm', wrist.home + QUARTER * wrist.dir, wrist.key); });
  // a hall pin lying on its side in front of the claw, its top pointing at the robot (the wrong way for an unturned
  // claw: its fingers would close along the pin), so the claw comes down on its neck
  const pin = r.w.addLoose({ ...LAYOUT.toys.find(t => t.kind === 'pin'), pos: [2.7, 0.6, 5.05] });
  pin.setRotation({ x: -Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }, true);
  r.run(0.5);
  const lying = pin.translation().y;
  r.run(2.5, () => r.limbs.reach('arm', Infinity, shoulder.key));        // servo 1: the arm down over the pin
  r.run(1, () => r.limbs.reach('claw', 0));                                // grab
  r.run(2.5, () => { r.limbs.reach('claw', 0); r.limbs.reach('arm', 0.9, shoulder.key); });   // servo 1: lift
  /** How far the pin's middle is from the middle of the claw's fingers. */
  const gap = () => new Vector3().copy(pin.translation()).distanceTo(r.at('7:fingerL').add(r.at('7:fingerR')).multiplyScalar(0.5));
  const lifted = pin.translation().y, grip = gap();
  let low = lifted, slid = 0;
  r.run(1, () => { r.limbs.reach('claw', 0); low = Math.min(low, pin.translation().y); slid = Math.max(slid, Math.abs(gap() - grip)); });
  const held = pin.translation().y;
  const q = r.bot.main.rotation(), lean = Math.acos(1 - 2 * (q.x * q.x + q.z * q.z)) * 180 / Math.PI;
  console.log(`  the pin lay at ${lying.toFixed(2)}, was lifted to ${lifted.toFixed(2)}, 1 s later ${held.toFixed(2)}, never under ${low.toFixed(2)} (slid ${slid.toFixed(3)} in the claw); the robot leans ${lean.toFixed(0)}° under its weight`);
  assert.ok(lifted > lying + 1, `the pin came off the floor (${lifted.toFixed(2)})`);
  assert.ok(low > lying + 1 && slid < 0.3, 'and the claw holds it all along');
  assert.ok(!r.bot.isWild());
  r.w.dispose();
});
