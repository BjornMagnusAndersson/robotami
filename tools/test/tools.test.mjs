/* Unit tests for the arms and tools (src/parts/tool.js) in headless physics (src/sim/robot.js) and the hall's controls
   for them (src/sim/limbs.js): the arm buttons move a servo-type part at its own speed through its whole way, and the
   claw buttons every finger part; a turntable turns the arm it carries; a gripper holds a crate in the air; a flipper flips a crate
   off its plate; a spinner spins while it has power and knocks a light toy away; a long arm holds its pose and doesn't
   whip; the example tool robots drive. Nothing goes wild. The example robots are in tools/builds.mjs. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three/webgpu';
import { PARTS } from '../../src/parts/index.js';
import { buildRobot } from '../../src/parts/build.js';
import { starterRobot } from '../../src/parts/starter.js';
import { createWorld, STEP } from '../../src/sim/world.js';
import { addRobot } from '../../src/sim/robot.js';
import { createLimbs, ARM, CLAW } from '../../src/sim/limbs.js';
import { driveFindings, wireFindings } from '../validate.mjs';
import { BUILDS } from '../builds.mjs';

const CRATE = { shape: { type: 'box', size: [2, 2, 2] }, mass: 0.8, friction: 0.6 };   // the test hall's crate (src/scenes/hall.js)

/**
 * A robot from saved data on a big floor at pos, settled for 0.5 s; pinned = held still in the air where it was put
 * (a kinematic body the test moves), power = the parts that get power (src/sim/robot.js power(); default all). Returns
 * { w, bot, built, limbs, run(seconds, each), angle(key), at(key) }: run steps the physics (calling each() before every
 * step), angle tells how far a moving piece has turned against the body it hangs on (radians, about its joint axis)
 * and at where a body is.
 */
async function rig(data, { pos = [0, 0.05, 0], pinned = false, power = null } = {}) {
  const w = await createWorld();
  w.addFloor(400, 400);
  const built = buildRobot(data, () => assert.fail('nothing reported'));
  const bot = addRobot(w, built, { pos });
  const limbs = createLimbs(bot, built, STEP);
  if (pinned) bot.main.setBodyType(w.RAPIER.RigidBodyType.KinematicPositionBased, true);
  bot.power(power);
  /** Run `seconds` of physics. */
  const run = (seconds, each) => { for (let i = 0; i < seconds / STEP; i++) { each?.(); w.step(); bot.remember(); } };
  /** How far body `key` is turned against its parent, about its joint axis. */
  function angle(key) {
    bot.sync(1);
    const b = built.bodies.find(x => x.key === key), parent = built.bodies.find(x => x.key === b.parent);
    const rel = parent.node.quaternion.clone().invert().multiply(b.node.quaternion);
    return 2 * Math.atan2(new Vector3(rel.x, rel.y, rel.z).dot(b.joint.axis), rel.w);
  }
  /** Where body `key` is now. */
  const at = key => new Vector3().copy(bot.body(key).translation());
  run(0.5);
  return { w, bot, built, limbs, run, angle, at };
}

/** The fastest any body of a robot moves right now (units per second). */
const fastest = ({ bot, built }) => Math.max(...built.bodies.map(b => new Vector3().copy(bot.body(b.key).linvel()).length()));

/** How upright a robot's main body stands (1 = upright, 0 = on its side). */
const upright = ({ bot }) => { const r = bot.main.rotation(); return 1 - 2 * (r.x * r.x + r.z * r.z); };

test('the arm buttons move each servo-type part at its own speed to its own end, the claw buttons every finger part; a spinner is no wheel', async () => {
  // a 4-wheeler with a turntable waist, a brain with an arm and claw on one ear and an arm and gripper on the other,
  // a flipper on its front and a spinner on its back corner
  const data = {
    id: 'all', v: 1, name: '',
    parts: [
      { n: 1, part: 'chassis-car4' },
      { n: 2, part: 'turntable', on: [1, 'top'], turn: 0 },
      { n: 3, part: 'brain', on: [2, 'top'], turn: 0 },
      { n: 4, part: 'servo-disk', on: [3, 'left'], turn: 3 },
      { n: 5, part: 'arm-short', on: [4, 'horn'], turn: 0 },
      { n: 6, part: 'claw', on: [5, 'end'], turn: 0 },
      { n: 7, part: 'servo-disk', on: [3, 'right'], turn: 1 },
      { n: 8, part: 'arm-short', on: [7, 'horn'], turn: 0 },
      { n: 9, part: 'gripper', on: [8, 'end'], turn: 0 },
      { n: 10, part: 'flipper', on: [1, 'front'], turn: 0 },
      { n: 11, part: 'spinner', on: [1, 'top-back-left'], turn: 0 },
    ],
    wires: [],
  };
  const r = await rig(data);
  const keys = kind => r.limbs.joints[kind].map(j => j.key);
  assert.deepEqual(keys('arm'), ['2:table', '4:disk', '7:disk', '10:plate']);
  assert.deepEqual(keys('claw'), ['6:fingerL', '6:fingerR', '9:jawL', '9:jawR']);
  assert.ok(keys('wheel').length === 4 && keys('wheel').every(k => k.startsWith('1:')), `only the car's wheels drive (${keys('wheel')})`);

  // every one held down (each is picked by its key, as the picker does): the flipper snaps out at once, the servos
  // follow at their speed, the turntable turns slowest
  const down = () => { for (const j of r.limbs.joints.arm) r.limbs.reach('arm', Infinity, j.key); };
  r.run(0.3, down);
  const early = { flip: r.angle('10:plate'), servo: r.angle('4:disk'), table: Math.abs(r.angle('2:table')) };
  console.log(`  after 0.3 s: flipper ${early.flip.toFixed(2)}, servo ${early.servo.toFixed(2)}, turntable ${early.table.toFixed(2)} rad`);
  assert.ok(early.flip > 1.4, 'the flipper is out already');
  assert.ok(early.servo > 0.35 && early.servo < 0.6, 'the servo is a third of the way');
  assert.ok(early.table > 0.15 && early.table < early.servo, 'the turntable turns slower');
  r.run(4, down);
  const end = j => j.from + j.dir * j.span;
  for (const j of r.limbs.joints.arm.filter(x => x.key !== '7:disk' && x.key !== '10:plate')) {
    assert.ok(Math.abs(r.angle(j.key) - end(j)) < 0.06, `${j.key} reached its end (${r.angle(j.key).toFixed(3)} of ${end(j).toFixed(3)})`);
  }
  assert.ok(r.angle('7:disk') < -1.9, `the right arm went down past level until its gripper met the floor (${r.angle('7:disk').toFixed(3)})`);
  assert.ok(r.angle('10:plate') > 1.8, `the flipper plate went down past level until its lip met the floor: a ramp (${r.angle('10:plate').toFixed(3)})`);

  // arms up again; the claw buttons open and close the claw and the gripper together (each as far as it goes)
  r.run(2, () => { for (const j of r.limbs.joints.arm) r.limbs.reach('arm', 0, j.key); });
  r.run(1, () => r.limbs.reach('claw', Infinity));
  assert.ok(Math.abs(r.angle('6:fingerL') - CLAW.max) < 0.03 && Math.abs(r.angle('9:jawR') - 0.35) < 0.03, 'both open (the gripper to its own limit)');
  r.run(1, () => r.limbs.reach('claw', 0));
  assert.ok(Math.abs(r.angle('6:fingerR') - CLAW.min) < 0.03 && Math.abs(r.angle('9:jawL') - CLAW.min) < 0.03, 'both close');
  assert.ok(new Vector3().copy(r.bot.body('11:rotor').angvel()).length() > 14, 'the spinner spins all along');
  assert.ok(!r.bot.isWild() && upright(r) > 0.95);
  r.w.dispose();
});

test('a turntable turns the arm it carries to its target and holds it there', async () => {
  // a servo on the turntable carries a long arm with a claw, sticking straight out forward
  const data = {
    id: 'waist', v: 1, name: '',
    parts: [
      { n: 1, part: 'chassis-car4' },
      { n: 2, part: 'turntable', on: [1, 'top'], turn: 0 },
      { n: 3, part: 'servo-disk', on: [2, 'top'], turn: 0 },
      { n: 4, part: 'arm-long', on: [3, 'horn'], turn: 0 },
      { n: 5, part: 'claw', on: [4, 'end'], turn: 0 },
    ],
    wires: [],
  };
  const r = await rig(data);
  const hub = r.at('2:table'), tip = () => r.at('5:fingerL').sub(hub);
  const before = tip();
  r.bot.aim('2:table', 1.2);                                 // a jump (a program could); the buttons walk there slowly
  r.run(3);
  const after = tip(), swung = Math.atan2(before.z, before.x) - Math.atan2(after.z, after.x);
  console.log(`  turntable at ${r.angle('2:table').toFixed(3)} rad (told 1.2), the claw swung ${swung.toFixed(3)} rad round it`);
  assert.ok(Math.abs(r.angle('2:table') - 1.2) < 0.03, 'the turntable reached its angle');
  assert.ok(Math.abs(swung - 1.2) < 0.05, 'and the arm on it swung round with it');
  assert.ok(after.length() > 3.5 && Math.abs(after.length() - before.length()) < 0.1, 'still at the same reach');
  assert.ok(!r.bot.isWild() && upright(r) > 0.98);
  r.w.dispose();
});

test('a gripper closes on a crate and holds it in the air; opened, it lets go', async () => {
  // a build plate held in the air with a gripper hanging under it: its jaws reach down round a crate on the floor
  const data = { id: 'grab', v: 1, name: '', parts: [{ n: 1, part: 'chassis-plate' }, { n: 2, part: 'gripper', on: [1, 'bottom-front'], turn: 0 }], wires: [] };
  const r = await rig(data, { pos: [0, 0.45, 0], pinned: true });
  r.run(0.6, () => r.limbs.reach('claw', Infinity));
  const between = r.at('2:jawL').add(r.at('2:jawR')).multiplyScalar(0.5);
  const crate = r.w.addLoose({ ...CRATE, pos: [between.x, 1.0, between.z] });
  r.run(0.3);
  r.run(1, () => r.limbs.reach('claw', 0));
  const grip = r.angle('2:jawL');
  const start = r.bot.main.translation();
  let lift = 0;
  r.run(1.5, () => {                                        // lift it 3 units in 1.2 s
    lift = Math.min(3, lift + (3 * STEP) / 1.2);
    r.bot.main.setNextKinematicTranslation({ x: start.x, y: start.y + lift, z: start.z });
  });
  const held = crate.translation().y;
  r.run(1);
  const later = crate.translation().y;
  console.log(`  the jaws stopped on the crate at ${grip.toFixed(3)} rad; crate lifted to ${held.toFixed(2)}, 1 s later ${later.toFixed(2)}`);
  assert.ok(grip > 0.02, 'the jaws stopped on the crate (not closed all the way)');
  assert.ok(held > 3.8 && later > 3.8, 'the crate went up with the gripper and stays there');
  r.run(1.5, () => r.limbs.reach('claw', Infinity));
  console.log(`  opened: the crate fell to ${crate.translation().y.toFixed(2)}`);
  assert.ok(crate.translation().y < 1.2, 'opened, it lets the crate fall');
  assert.ok(!r.bot.isWild());
  r.w.dispose();
});

test('a flipper flips a crate lying on its plate into the air, and the robot stays on its wheels', async () => {
  // a flipper on the 4-wheeler's top: its plate lies flat like a lid, a crate on it. Its "up" is the lid flipped up
  // (where its load is highest, src/sim/limbs.js): the arm-up button flips it, arm down puts it back
  const r = await rig({ id: 'flip', v: 1, name: '', parts: [{ n: 1, part: 'chassis-car4' }, { n: 2, part: 'flipper', on: [1, 'top'], turn: 0 }], wires: [] });
  const plate = r.at('2:plate');
  const crate = r.w.addLoose({ ...CRATE, pos: [plate.x, plate.y + 1.13, plate.z - 0.95] });
  r.run(0.5);
  const rest = crate.translation().y;
  let top = rest, speed = 0;
  assert.equal(r.limbs.joints.arm[0].home, r.limbs.joints.arm[0].span, 'built all the way down');
  r.run(1.5, () => {
    r.limbs.reach('arm', 0);
    top = Math.max(top, crate.translation().y);
    speed = Math.max(speed, new Vector3().copy(crate.linvel()).length());
  });
  r.run(2, () => r.limbs.reach('arm', Infinity));
  console.log(`  the crate lay at ${rest.toFixed(2)}, flew up to ${top.toFixed(2)} at up to ${speed.toFixed(1)} units/s; the robot stands ${upright(r).toFixed(3)}`);
  assert.ok(top > rest + 1 && speed > 15, 'the crate was flipped up, fast');
  assert.ok(upright(r) > 0.98 && !r.bot.isWild(), 'the robot stays on its wheels');
  r.w.dispose();
});

test('a spinner spins while it has power and knocks a light toy away; without power it stays still', async () => {
  // a box with a spinner on its front (its bar spins up and down in front of it), a light ball where the bar sweeps
  const data = { id: 'spin', v: 1, name: '', parts: [{ n: 1, part: 'chassis-box' }, { n: 2, part: 'spinner', on: [1, 'front'], turn: 0 }], wires: [] };
  const knock = {};
  for (const power of [null, new Map()]) {
    const r = await rig(data, { power });
    const rotor = r.at('2:rotor'), spot = new Vector3(rotor.x, 0.32, rotor.z + 0.16);
    const ball = r.w.addLoose({ shape: { type: 'ball', r: 0.3 }, pos: spot.toArray(), mass: 0.15, friction: 0.6 });
    let speed = 0;
    r.run(1.5, () => { speed = Math.max(speed, new Vector3().copy(ball.linvel()).length()); });
    const spin = new Vector3().copy(r.bot.body('2:rotor').angvel()).length();
    knock[power ? 'off' : 'on'] = { spin, speed, moved: new Vector3().copy(ball.translation()).distanceTo(spot) };
    assert.ok(!r.bot.isWild() && upright(r) > 0.98);
    if (power) {                                             // and a spinning spinner whose wire is pulled out coasts to a stop
      r.bot.power(null);
      r.run(1);
      r.bot.power(new Map());
      r.run(2);
      knock.coast = new Vector3().copy(r.bot.body('2:rotor').angvel()).length();
    }
    r.w.dispose();
  }
  console.log(`  with power: ${knock.on.spin.toFixed(1)} rad/s, the ball flew ${knock.on.moved.toFixed(1)} units at up to ${knock.on.speed.toFixed(1)} units/s; `
    + `without: ${knock.off.spin.toFixed(1)} rad/s, the ball moved ${knock.off.moved.toFixed(2)}; unplugged it coasted down to ${knock.coast.toFixed(2)} rad/s in 2 s`);
  assert.ok(knock.on.spin > 14 && knock.on.speed > 6 && knock.on.moved > 3, 'with power it spins and knocks the ball away');
  assert.ok(knock.off.spin < 0.1 && knock.off.moved < 0.1, 'without power nothing moves');
  assert.ok(knock.coast < 0.5, 'unplugged, it stops by itself');
});

test('a long arm with a gripper holds its pose on a servo and is not whipped round much faster than a short one', async () => {
  // the starter robot with a long arm and a gripper instead of the short arm and claw
  const long = starterRobot();
  long.parts[4].part = 'arm-long';
  long.parts[5].part = 'gripper';
  /** Arm down with the buttons and held for 2 s; then the servo told to jump limit to limit. Returns the pose and the fastest piece. */
  async function swing(data) {
    const r = await rig(data);
    let steps = 0;
    while (!r.limbs.reach('arm', ARM.down) && steps < 3 / STEP) { r.w.step(); r.bot.remember(); steps++; }
    r.run(2);
    const held = r.angle('4:disk'), stands = upright(r);
    let whip = 0;
    for (const a of [0, 1.5, -1.5, 1.5]) {
      r.bot.aim('4:disk', a);
      r.run(1, () => { whip = Math.max(whip, fastest(r)); });
    }
    const wild = r.bot.isWild();
    r.w.dispose();
    return { held, stands, whip, wild };
  }
  const [l, s] = [await swing(long), await swing(starterRobot())];
  console.log(`  arm held at ${l.held.toFixed(3)} rad (told ${ARM.down}), robot stands ${l.stands.toFixed(3)}; told to jump: fastest piece ${l.whip.toFixed(1)} units/s (short arm ${s.whip.toFixed(1)})`);
  assert.ok(Math.abs(l.held - ARM.down) < 0.05, 'the long arm holds where it was told (it hardly sags)');
  assert.ok(l.stands > 0.98, 'the robot stays on its wheels');
  assert.ok(l.whip < 100 && l.whip < s.whip * 2.5, 'the servo has not the strength to whip it round');
  assert.ok(!l.wild && !s.wild);
});

test('the example tool robots drive straight, turn and are wired sensibly; the heavy crane turns slowly', async () => {
  for (const name of ['flipperCar', 'spinnerBot', 'scoopCar']) {
    assert.deepEqual(await driveFindings(BUILDS[name]()), [], name);
    assert.deepEqual(wireFindings(BUILDS[name](), PARTS.get), [], name);
  }
  // the crane carries a lot on top: it drives like the others but turns on the spot only about 0.4 rad in a second
  // (physics: the soft throttle of the drive buttons against a heavy robot's tyres)
  const crane = await driveFindings(BUILDS.crane());
  console.log('  crane:', crane);
  assert.deepEqual(crane.filter(f => !f.startsWith('turn ')), [], 'the crane drives straight and rests on its wheels');
  assert.deepEqual(wireFindings(BUILDS.crane(), PARTS.get), []);
});
