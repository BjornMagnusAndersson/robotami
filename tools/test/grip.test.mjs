/* Unit tests for gripping and lifting in headless physics (B-041, B-042, D-064).
   - A pin held in the claw of his wrist robot (tools/builds.mjs wristArm) lies still and stays held while he drives,
     turns, swings the arm and turns the wrist – tried at a spread of spots, since where the claw comes down on the pin
     decides a lot.
   - The fit table: which toy each arm and tool can lift off the floor (the tool turned a quarter on the arm's end, so
     it closes left–right). A short arm with a gripper lifts a crate; a long arm mostly tips the robot over; the claw
     is too small for a crate; nothing lifts the big ball (it is for pushing).
   - Straining (src/sim/limbs.js strain): a servo told to lift that falls far behind, or whose robot tips over instead,
     is noticed after ¾ s – the test hall then says why (src/scenes/testdrive.js); a servo far behind with its robot
     upright is itself too weak (tooWeak: Hannes then points at a stronger servo). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from 'three/webgpu';
import '../../src/parts/index.js';
import { buildRobot } from '../../src/parts/build.js';
import { starterRobot } from '../../src/parts/starter.js';
import { createWorld, STEP } from '../../src/sim/world.js';
import { addRobot } from '../../src/sim/robot.js';
import { createLimbs, strain, tooWeak, STRAIN } from '../../src/sim/limbs.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { BUILDS } from '../builds.mjs';

const QUARTER = Math.PI / 2;
const ARM_DOWN = 1.5;                                        // a quarter turn forward from up: the starter's arm straight out
const TOY = kind => LAYOUT.toys.find(t => t.kind === kind);

/**
 * A robot from saved data on a big floor, settled. Returns { w, bot, limbs, run(seconds, each), grip(), up() }:
 * grip = the middle of the tool's moving pieces' shapes (between its fingers or jaws), up = how upright it stands.
 */
async function rig(data) {
  const w = await createWorld();
  w.addFloor(400, 400);
  const built = buildRobot(data, () => assert.fail('nothing reported'));
  const bot = addRobot(w, built, { pos: [0, 0.05, 0] });
  const limbs = createLimbs(bot, built, STEP);
  /** Run `seconds` of physics, calling each(i) before step i. */
  const run = (seconds, each) => { for (let i = 0; i < seconds / STEP; i++) { each?.(i); w.step(); bot.remember(); } };
  /** The middle of the tool's fingers or jaws. */
  function grip() {
    const at = new Vector3();
    let n = 0;
    for (const { key } of limbs.joints.claw) {
      const body = bot.body(key);
      for (let i = 0; i < body.numColliders(); i++, n++) at.add(new Vector3().copy(body.collider(i).translation()));
    }
    return at.multiplyScalar(1 / n);
  }
  /** How upright the robot stands (1 = upright, 0 = on its side). */
  const up = () => { const r = bot.main.rotation(); return 1 - 2 * (r.x * r.x + r.z * r.z); };
  run(0.5);
  return { w, bot, limbs, run, grip, up };
}

/** The starter robot with another arm and tool, the tool turned a quarter on the arm's end (it closes left–right). */
function armWith(arm, tool) {
  const data = starterRobot();
  data.parts[4].part = arm;
  Object.assign(data.parts[5], { part: tool, turn: 1 });
  return data;
}

/**
 * His wrist robot picks up a hall pin lying on its side at (x, z) the way the servos test does: wrist a quarter turn,
 * claw open, arm down over the pin, grab, lift. Returns the rig and the pin, and rel(): the pin's place and turn in the
 * claw's own frame (the wrist's disk, which carries the claw).
 */
async function pinInClaw(x, z) {
  const r = await rig(BUILDS.wristArm()), [shoulder, wrist] = r.limbs.joints.arm;
  r.run(2, () => { r.limbs.reach('claw', Infinity); r.limbs.reach('arm', wrist.home + QUARTER * wrist.dir, wrist.key); });
  const pin = r.w.addLoose({ ...TOY('pin'), pos: [x, 0.6, z] });
  pin.setRotation({ x: -Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }, true);
  r.run(0.5);
  r.run(2.5, () => r.limbs.reach('arm', Infinity, shoulder.key));
  r.run(1, () => r.limbs.reach('claw', 0));
  r.run(2.5, () => { r.limbs.reach('claw', 0); r.limbs.reach('arm', 0.9, shoulder.key); });
  const palm = r.bot.body(wrist.key), turn = new Quaternion();
  /** The pin's place and turn in the claw's frame. */
  function rel() {
    const p = palm.translation(), q = palm.rotation(), t = pin.translation(), s = pin.rotation();
    turn.set(q.x, q.y, q.z, q.w).invert();
    return { at: new Vector3(t.x - p.x, t.y - p.y, t.z - p.z).applyQuaternion(turn), turn: turn.clone().multiply(new Quaternion(s.x, s.y, s.z, s.w)) };
  }
  return { ...r, pin, rel, shoulder, wrist };
}

test('a pin held in the claw lies still and stays held while he drives, turns, swings the arm and turns the wrist (B-041)', async () => {
  const close = r => r.limbs.reach('claw', 0);
  // what he does with the pin in the claw: hold still, drive forward and back, turn both ways, swing the arm up and
  // down, turn the wrist from end to end (the claw closed all along)
  const play = [
    ['still', 1, r => close(r)],
    ['drive', 2, (r, i) => { close(r); r.bot.drive(i < 60 ? 1 : -1, 0); }],
    ['turn', 2, (r, i) => { close(r); r.bot.drive(0, i < 60 ? 0.5 : -0.5); }],
    ['arm', 3, (r, i) => { close(r); r.bot.drive(0, 0); r.limbs.reach('arm', Math.floor(i / 60) % 2 ? 0.9 : 0.3, r.shoulder.key); }],
    ['wrist', 2, (r, i) => { close(r); r.limbs.reach('arm', i < 60 ? 0 : r.wrist.span, r.wrist.key); }],
  ];
  const shakes = [], fell = [];
  let lifted = 0, spots = 0;
  for (const x of [2.5, 2.7, 2.9]) {
    for (const z of [4.8, 5.0, 5.2]) {
      spots++;
      const r = await pinInClaw(x, z);
      if (r.pin.translation().y > 2) {
        lifted++;
        for (const [name, seconds, act] of play) {
          // shake: how fast the pin moves about in the claw (units per second, step to step), while it holds still
          let before = r.rel(), sum = 0, n = 0;
          r.run(seconds, i => {
            act(r, i);
            const now = r.rel();
            sum += (now.at.distanceTo(before.at) / STEP) ** 2;
            n++;
            before = now;
          });
          if (name === 'still') shakes.push(Math.sqrt(sum / n));
          if (r.pin.translation().y < 1.5) { fell.push(`${x},${z} ${name}`); break; }
        }
        assert.ok(!r.bot.isWild());
      }
      r.w.dispose();
    }
  }
  shakes.sort((a, b) => a - b);
  const shake = shakes[shakes.length >> 1];
  console.log(`  ${lifted} of ${spots} pins picked up; held still, a pin moves about in the claw at ${shake.toFixed(3)} units/s (middle of ${shakes.length}); dropped: ${fell.join('; ') || 'none'}`);
  // before B-041's fix: 6 of 9 picked up, shaking at 1.5 units/s, and 5 of those 6 dropped
  assert.ok(lifted >= 8, 'the claw picks up the pin from nearly every spot');
  assert.ok(shake < 0.15, 'held still, the pin lies still in the claw');
  assert.ok(fell.length <= 3, 'and at most spots it stays held through all he does with it (a pin held far from its middle can swing out)');
});

/**
 * Lower an arm's open tool round a toy on the floor, close it and lift (as he does in the hall: arm down until the
 * tool's grip is at the toy's middle, close, arm up). dz, dy = how far the toy sits from where the grip came down
 * (forward, and the grip higher). Returns how far the toy rose and stayed up after 3 s more, and how upright the
 * robot stands at the end.
 */
async function lift(data, kind, { dz = 0, dy = 0 } = {}) {
  const r = await rig(data), [shoulder] = r.limbs.joints.arm;
  // toy: [its middle's height on the floor, the grip's height to reach for, its turn]
  const [half, reach, yaw] = { crate: [1, 1, 0], pin: [1.5, 2, 0], ball: [1.4, 1.4, 0] }[kind];
  r.run(1, () => r.limbs.reach('claw', Infinity));
  let place = 0, at = r.grip();
  while (place < shoulder.span && at.y > reach + dy) {        // the arm down, a little at a time, until the grip is there
    place += 0.02;
    r.run(0.35, () => { r.limbs.reach('arm', place, shoulder.key); r.limbs.reach('claw', Infinity); });
    at = r.grip();
  }
  r.run(2, () => { r.limbs.reach('arm', 0, shoulder.key); r.limbs.reach('claw', Infinity); });
  const toy = r.w.addLoose({ ...TOY(kind), yaw, pos: [at.x, half, at.z + dz] });
  r.run(0.5);
  r.run(2.5, () => { r.limbs.reach('arm', place, shoulder.key); r.limbs.reach('claw', Infinity); });
  r.run(1.2, () => r.limbs.reach('claw', 0));
  r.run(3, () => { r.limbs.reach('claw', 0); r.limbs.reach('arm', 0.6, shoulder.key); });
  r.run(3, () => r.limbs.reach('claw', 0));
  const rose = toy.translation().y - half, up = r.up();
  assert.ok(!r.bot.isWild());
  r.w.dispose();
  return { rose, up };
}

test('the fit table: which toy each arm and tool can lift off the floor (D-064)', async () => {
  // [toy, arm, tool, can lift?] – tried from 4 places round where the grip came down: yes = 3 or 4 of them, no = 0 or 1
  const table = [
    ['crate', 'arm-short', 'gripper', true],
    ['crate', 'arm-long', 'gripper', false],   // the 3-wheeler tips over sideways with a crate that far out (strain says why); now and then it lifts
    ['crate', 'arm-short', 'claw', false],     // the claw opens about 1.7: too small for a 2-unit crate
    ['crate', 'arm-long', 'claw', false],
    ['pin', 'arm-short', 'claw', true],        // a standing pin, by its post
    ['pin', 'arm-long', 'claw', true],
    ['pin', 'arm-short', 'gripper', false],    // the gripper's jaws close no narrower than about 1.4: a pin falls through
    ['ball', 'arm-short', 'claw', false],      // the big ball is for pushing (a scoop)
    ['ball', 'arm-short', 'gripper', false],
  ];
  const found = [];
  for (const [kind, arm, tool, can] of table) {
    let lifts = 0, lean = 1;
    for (const [dz, dy] of [[0, -0.2], [0, 0.2], [0.3, -0.2], [0.3, 0.2]]) {
      const { rose, up } = await lift(armWith(arm, tool), kind, { dz, dy });
      if (rose > 2) lifts++;
      lean = Math.min(lean, up);
    }
    found.push(`${kind} ${arm} ${tool}: ${lifts}/4${lean < 0.82 ? ' (tipped)' : ''}`);
    assert.ok(can ? lifts >= 3 : lifts <= 1, `${kind} with ${arm} and ${tool}: ${can ? 'lifts' : 'does not lift'} (${lifts} of 4)`);
  }
  console.log(`  ${found.join('; ')}`);
});

test('strain: a servo told to lift that falls far behind, or whose robot leans over, strains after ¾ s; nothing else does', () => {
  /** The count after a run of steps, each { lifting, behind, up }. */
  const after = steps => steps.reduce((count, now) => strain(count, now), 0);
  const fine = { lifting: true, behind: 0.1, up: 0.9 }, stuck = { lifting: true, behind: 0.5, up: 1 }, tipping = { lifting: true, behind: 0, up: 0.5 };
  assert.equal(after(Array(200).fill(fine)), 0, 'lifting a crate as it should (a little behind, leaning ≈ 26°): never');
  assert.equal(after(Array(STRAIN.ticks).fill(stuck)), STRAIN.ticks, 'far behind for ¾ s: strains');
  assert.equal(after(Array(STRAIN.ticks).fill(tipping)), STRAIN.ticks, 'leaning over for ¾ s: strains');
  assert.equal(after([...Array(30).fill(stuck), fine, ...Array(30).fill(stuck)]), 30, 'a step without strain starts the count again');
  assert.equal(after(Array(100).fill({ ...stuck, lifting: false })), 0, 'not told to lift (pushed down into the floor, let go): never');
  assert.equal(after([...Array(STRAIN.ticks - 1).fill(tipping)]), STRAIN.ticks - 1, 'not yet before ¾ s');
  assert.ok(tooWeak(stuck), 'far behind with the robot upright: the servo itself is too weak (a stronger one would lift it)');
  assert.ok(!tooWeak(tipping) && !tooWeak({ ...stuck, up: 0.5 }), 'a robot leaning over is not helped by a stronger servo');
});

/**
 * Hold the arm-up button on robot `r` for `seconds` (the picked servo is its first) as the test hall watches it:
 * returns the most steps the servo strained in a row.
 */
function holdUp(r, seconds) {
  const [shoulder] = r.limbs.joints.arm;
  let count = 0, most = 0;
  r.run(seconds, () => {
    r.limbs.reach('claw', 0);
    r.limbs.reach('arm', 0, shoulder.key);
    count = strain(count, { lifting: true, behind: r.limbs.behind(shoulder.key), up: r.up() });
    most = Math.max(most, count);
  });
  return most;
}

test('strain in physics: a long arm tipping its robot over with a crate strains, a short arm lifting it does not', async () => {
  const most = {};
  for (const [name, arm, dz] of [['short', 'arm-short', 0.3], ['long', 'arm-long', 0.1]]) {
    const r = await rig(armWith(arm, 'gripper')), [shoulder] = r.limbs.joints.arm;
    // the arm down round a crate (found the same way as the fit table), the gripper closed, then the arm-up button held
    r.run(1, () => r.limbs.reach('claw', Infinity));
    let place = 0;
    while (r.grip().y > 1) { place += 0.02; r.run(0.35, () => { r.limbs.reach('arm', place, shoulder.key); r.limbs.reach('claw', Infinity); }); }
    const at = r.grip();
    r.run(2, () => { r.limbs.reach('arm', 0, shoulder.key); r.limbs.reach('claw', Infinity); });
    r.w.addLoose({ ...TOY('crate'), pos: [at.x, 1, at.z + dz] });
    r.run(3, () => { r.limbs.reach('arm', place, shoulder.key); r.limbs.reach('claw', Infinity); });
    r.run(1.2, () => r.limbs.reach('claw', 0));
    most[name] = { strain: holdUp(r, 3), up: r.up() };
    r.w.dispose();
  }
  // and an arm pushed up against a fixed bar it can't lift: it falls further and further behind
  const r = await rig(armWith('arm-short', 'claw'));
  r.run(2, () => r.limbs.reach('arm', ARM_DOWN, r.limbs.joints.arm[0].key));
  const tip = r.grip();
  r.w.addStatics([{ type: 'box', size: [4, 0.5, 4], pos: [tip.x, tip.y + 1.6, tip.z] }]);
  r.run(0.2);
  most.bar = { strain: holdUp(r, 2), up: r.up() };
  r.w.dispose();
  console.log(`  ${Object.entries(most).map(([k, v]) => `${k}: strained ${v.strain} steps in a row, stands ${v.up.toFixed(2)}`).join('; ')}`);
  assert.equal(most.short.strain, 0, 'the short arm lifts its crate without straining');
  assert.ok(most.long.strain >= STRAIN.ticks && most.long.up < 0.82, 'the long arm tips its robot over: it strains');
  assert.ok(most.bar.strain >= STRAIN.ticks, 'an arm pushing up against a fixed bar strains');
});
