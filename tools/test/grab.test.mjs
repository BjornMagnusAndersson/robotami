/* Unit tests for picking things up in the test hall (src/sim/grab.js, D-077).
   - Aiming by eye: creeping up to a pin, the ring says "close now" (ready) and closing then always catches it; lowered
     onto a pin up to about half a unit off, the claw lifts it more often than physics alone did.
   - A caught pin is held: it stays in the claw while he drives, turns and swings the arm (also in his wrist robot, where
     physics alone let some slip out); opening lets it go.
   - The weight stays real: a held crate still pulls the long arm down and tips the robot ("too heavy"); the short arm
     lifts it without straining.
   - It is honest about fit: a gripper doesn't hold a pin (it falls between the jaws), a claw doesn't hold a crate, and
     a claw whose fingers would close along a standing pin never aims at it (a claw left unturned on the arm); a
     crate never glows for a claw (too wide for it every way), but does for a gripper.
   - The glow and the creep: the nearest toy in reach is the one target; the robot creeps only while one glows or a
     lowered claw comes up to a toy (not just because the claw is down); driven in at full speed, it has slowed in
     time and catches the pin.
   - The same steps give the same result.
   - A tentacle arm (a gift part) with a claw on its tip lifts pins as well as the short arm does. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { buildRobot } from '../../src/parts/build.js';
import { starterRobot } from '../../src/parts/starter.js';
import { createWorld, STEP } from '../../src/sim/world.js';
import { addRobot } from '../../src/sim/robot.js';
import { createLimbs, strain, armButton, STRAIN } from '../../src/sim/limbs.js';
import { createGrab, GRAB } from '../../src/sim/grab.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { BUILDS } from '../builds.mjs';

const TOY = kind => LAYOUT.toys.find(t => t.kind === kind);
const HALF = { pin: 1.5, crate: 1 };                        // a toy's middle over the floor, standing
const LYING = { x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 };   // a pin lying on its side, across the robot's way

/** The starter robot with another arm and tool, the tool turned (a quarter: it closes left–right with the arm down). */
function armWith(arm, tool, turn = 1) {
  const data = starterRobot();
  data.parts[4].part = arm;
  Object.assign(data.parts[5], { part: tool, turn });
  return data;
}

/**
 * A robot from saved data on a big floor, settled, with grabbing (helped = false: physics alone, grab never asked).
 * Returns { w, bot, limbs, grab, toys, events, run(seconds, each), add(kind, pos, turn), up() }.
 */
async function rig(data, helped = true) {
  const w = await createWorld();
  w.addFloor(400, 400);
  const built = buildRobot(data, () => assert.fail('nothing reported'));
  const bot = addRobot(w, built, { pos: [0, 0.05, 0] });
  const limbs = createLimbs(bot, built, STEP), toys = [], events = [];
  const grab = createGrab(w, bot, built, limbs, toys);
  let tick = 0;
  /** Run `seconds` of physics, calling each(i) before step i (and grab after every step, as the test hall does). */
  const run = (seconds, each) => {
    for (let i = 0; i < seconds / STEP; i++) {
      each?.(i);
      w.step();
      tick++;
      if (helped) for (const e of grab.step()) events.push(`${tick} ${e.kind} ${e.toy}`);
    }
  };
  /** Put a toy of `kind` at pos (turned by `turn`, a quaternion) and return its body. */
  const add = (kind, pos, turn = null) => {
    const toy = { ...TOY(kind), pos }, body = w.addLoose(toy);
    if (turn) body.setRotation(turn, true);
    toys.push({ toy, body });
    return body;
  };
  /** How upright the robot stands (1 = upright, 0 = on its side). */
  const up = () => { const r = bot.main.rotation(); return 1 - 2 * (r.x * r.x + r.z * r.z); };
  run(0.5);
  grab.step();
  return { w, bot, limbs, grab, toys, events, run, add, up, shoulder: limbs.joints.arm[0] };
}

/**
 * Where robot `data`'s first tool comes down to `height` above the floor (its arm lowered bit by bit, the tool open):
 * { place (the arm's place), at (the tool's middle there) }. Found once per robot and kept.
 */
const found = new Map();
async function comesDown(data, height) {
  const key = JSON.stringify(data) + height;
  if (found.has(key)) return found.get(key);
  const r = await rig(data);
  r.run(1, () => r.limbs.reach('claw', Infinity));
  let place = 0;
  while (place < r.shoulder.span && r.grab.tools[0].at.y > height) {
    place += 0.02;
    r.run(0.35, () => { r.limbs.reach('arm', place, r.shoulder.key); r.limbs.reach('claw', Infinity); });
  }
  const spot = { place, at: r.grab.tools[0].at.clone() };
  r.w.dispose();
  found.set(key, spot);
  return spot;
}

/** Close the tool, lift the arm a little, hold it a second: did the toy (its middle at `half` when it stood) rise off the floor? */
function closeAndLift(r, toy, half) {
  r.run(1.2, () => r.limbs.reach('claw', 0));
  r.run(3, () => { r.limbs.reach('claw', 0); r.limbs.reach('arm', 0.6, r.shoulder.key); });
  r.run(1, () => r.limbs.reach('claw', 0));
  assert.ok(!r.bot.isWild());
  return toy.translation().y > half + 1;
}

/**
 * The tool lowered onto a toy: robot `data` with its tool open and arm up, a toy put (dx, dz) off where the tool comes
 * down to `height`, the arm lowered onto it, closed, lifted. Returns the rig, the toy and whether it rose.
 */
async function pickUp(data, kind, dx, dz, { helped = true, height = 2, lying = false } = {}) {
  const { place, at } = await comesDown(data, height);
  const r = await rig(data, helped);
  r.run(1, () => r.limbs.reach('claw', Infinity));
  const half = lying ? 0.55 : HALF[kind], toy = r.add(kind, [at.x + dx, half, at.z + dz], lying ? LYING : null);
  r.run(0.5);
  r.run(2.5, () => { r.limbs.reach('arm', place, r.shoulder.key); r.limbs.reach('claw', Infinity); });
  return { ...r, toy, rose: closeAndLift(r, toy, half) };
}

/**
 * He aims by eye, as in the hall: the arm lowered to a pin's neck and the claw opened first, a pin standing ahead of the
 * claw, `dx` off to the side (he lined up roughly); he creeps forward until the ring says "close now" (or for `steps`
 * steps; at most 4 s), stops, closes and lifts. Returns the rig, whether it rose, the steps driven and what the ring
 * said when he closed.
 */
async function driveIn(data, dx, { helped = true, steps = Infinity } = {}) {
  const { place, at } = await comesDown(data, 2);
  const r = await rig(data, helped);
  r.run(2.5, () => { r.limbs.reach('arm', place, r.shoulder.key); r.limbs.reach('claw', Infinity); });
  const toy = r.add('pin', [at.x + dx, HALF.pin, at.z + 2.5]);
  r.run(0.5);
  let driven = 0;
  while (driven < Math.min(steps, 240) && !(steps === Infinity && r.grab.ready)) { r.run(STEP, () => r.bot.drive(GRAB.creep, 0)); driven++; }
  r.bot.drive(0, 0);
  r.run(0.3);
  const ready = r.grab.ready;
  return { ...r, toy, driven, ready, rose: closeAndLift(r, toy, HALF.pin) };
}

/** Drive forward and back, turn both ways, the claw kept closed: is the toy (its middle at `half` standing) still up? */
function roughRide(r, toy, half) {
  r.run(2, i => { r.limbs.reach('claw', 0); r.bot.drive(i < 60 ? 1 : -1, 0); });
  r.run(2, i => { r.limbs.reach('claw', 0); r.bot.drive(0, i < 60 ? 0.5 : -0.5); });
  r.bot.drive(0, 0);
  r.run(1, () => r.limbs.reach('claw', 0));
  return toy.translation().y > half + 1;
}

test('aiming by eye with the starter robot as it comes: creeping up to a pin, "close now" always catches it, and it stays held while he drives', async () => {
  const data = starterRobot(), sides = [-0.45, -0.3, -0.15, 0, 0.15, 0.3, 0.45];
  const count = { readies: 0, misled: 0, caught: 0, kept: 0, alone: 0, aloneKept: 0 };
  for (const dx of sides) {
    const r = await driveIn(data, dx);
    if (r.ready) { count.readies++; if (!r.rose) count.misled++; }
    if (r.rose) { count.caught++; if (roughRide(r, r.toy, HALF.pin)) count.kept++; }
    r.w.dispose();
    const a = await driveIn(data, dx, { helped: false, steps: r.driven });   // the same moves, physics alone
    if (a.rose) { count.alone++; if (roughRide(a, a.toy, HALF.pin)) count.aloneKept++; }
    a.w.dispose();
  }
  const { readies, misled, caught, kept, alone, aloneKept } = count;
  console.log(`  ${sides.length} pins up to 0.45 to the side: the ring said "close now" ${readies} times (wrongly ${misled}); caught ${caught}, kept through a rough ride ${kept}; physics alone, the same moves: lifted ${alone}, kept ${aloneKept}`);
  assert.ok(readies >= sides.length - 2, 'creeping in, the ring says "close now" for nearly every pin');
  assert.equal(misled, 0, '"close now" always catches');
  assert.equal(kept, caught, 'every caught pin stays held while he drives and turns');
  assert.ok(kept >= aloneKept, 'and the help never holds fewer than physics alone');
});

test('the arm-down button stops at the floor (D-104): held longer than needed, the claw waits just over the floor, the robot level, and driving in to a pin catches it', async () => {
  // his case: he holds arm-down 3 s (longer than it takes), opens the claw, drives at a pin he lined up roughly (dx off
  // to the side) until the ring says "close now" (at most 4 s), closes and lifts – the button as it is now and as it was
  // (all the way down, pressing into the floor)
  const sides = [-0.45, -0.3, -0.15, 0, 0.15, 0.3, 0.45], counts = {};
  for (const [name, down] of [['floor', armButton(-1)], ['all the way', Infinity]]) {
    let caught = 0, level = true, clear = true;
    for (const dx of sides) {
      const r = await rig(starterRobot());
      r.run(3, () => { r.limbs.reach('arm', down, r.shoulder.key); r.limbs.reach('claw', Infinity); });
      level &&= r.up() > 0.999;
      clear &&= r.grab.tools[0].at.y - r.grab.tools[0].ground > 0.5;
      const at = r.grab.tools[0].at, toy = r.add('pin', [at.x + dx, HALF.pin, at.z + 3]);
      r.run(0.5);
      for (let i = 0; i < 240 && !r.grab.ready; i++) r.run(STEP, () => { r.limbs.reach('arm', down, r.shoulder.key); r.bot.drive(r.grab.creep ? GRAB.creep : 1, 0); });
      r.bot.drive(0, 0);
      r.run(0.3);
      if (closeAndLift(r, toy, HALF.pin)) caught++;
      r.w.dispose();
    }
    counts[name] = { caught, level, clear };
  }
  console.log(`  pins caught of ${sides.length}: arm down to the floor ${counts.floor.caught}, all the way down ${counts['all the way'].caught}`);
  assert.ok(counts.floor.level && counts.floor.clear, 'held down, the robot stands level and the claw stays clear of the floor');
  assert.ok(counts.floor.caught >= sides.length - 1, 'nearly every pin is caught');
  assert.ok(counts.floor.caught > counts['all the way'].caught, 'more than when the arm pressed on into the floor');
});

test('his wrist robot: a lying pin it picks up stays in the claw through everything he does with it (B-041)', async () => {
  // as in grip.test.mjs: the wrist turned a quarter, the claw open, the arm down over a pin lying on its side, closed, lifted
  const QUARTER = Math.PI / 2, found = { lifted: 0, fell: [] };
  for (const helped of [false, true]) {
    let lifted = 0;
    const fell = [];
    for (const x of [2.5, 2.7, 2.9]) {
      for (const z of [4.8, 5.0, 5.2]) {
        const r = await rig(BUILDS.wristArm(), helped), [shoulder, wrist] = r.limbs.joints.arm;
        r.run(2, () => { r.limbs.reach('claw', Infinity); r.limbs.reach('arm', wrist.home + QUARTER * wrist.dir, wrist.key); });
        const pin = r.add('pin', [x, 0.6, z], { x: -Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 });
        r.run(0.5);
        r.run(2.5, () => r.limbs.reach('arm', Infinity, shoulder.key));
        r.run(1, () => r.limbs.reach('claw', 0));
        r.run(2.5, () => { r.limbs.reach('claw', 0); r.limbs.reach('arm', 0.9, shoulder.key); });
        if (pin.translation().y > 2) {
          lifted++;
          const close = () => r.limbs.reach('claw', 0);
          const play = [
            ['drive', 2, i => { close(); r.bot.drive(i < 60 ? 1 : -1, 0); }],
            ['turn', 2, i => { close(); r.bot.drive(0, i < 60 ? 0.5 : -0.5); }],
            ['arm', 3, i => { close(); r.bot.drive(0, 0); r.limbs.reach('arm', Math.floor(i / 60) % 2 ? 0.9 : 0.3, shoulder.key); }],
            ['wrist', 2, i => { close(); r.limbs.reach('arm', i < 60 ? 0 : wrist.span, wrist.key); }],
          ];
          for (const [name, seconds, act] of play) {
            r.run(seconds, act);
            if (pin.translation().y < 1.5) { fell.push(`${x},${z} ${name}`); break; }
          }
        }
        assert.ok(!r.bot.isWild());
        r.w.dispose();
      }
    }
    if (helped) Object.assign(found, { lifted, fell }); else found.alone = { lifted, fell };
  }
  console.log(`  9 lying pins: physics alone lifts ${found.alone.lifted} and drops ${found.alone.fell.length} (${found.alone.fell.join('; ') || 'none'}); with the help ${found.lifted}, dropped ${found.fell.length}`);
  assert.ok(found.lifted >= found.alone.lifted, 'it picks up at least as many');
  assert.deepEqual(found.fell, [], 'and none slips out any more');
});

test('lowered onto a pin from above: up to half a unit off still lifts it more often', async () => {
  const data = armWith('arm-short', 'claw');
  let helped = 0, alone = 0;
  for (const dx of [-0.45, -0.15, 0.15, 0.45]) {
    for (const dz of [-0.3, 0, 0.3, 0.6]) {
      for (const help of [false, true]) {
        const r = await pickUp(data, 'pin', dx, dz, { helped: help });
        if (r.rose) { if (help) helped++; else alone++; }
        r.w.dispose();
      }
    }
  }
  console.log(`  16 pins up to 0.45 off where the claw comes down: physics alone lifts ${alone}, with the help ${helped}`);
  assert.ok(helped >= alone + 2);
});

test('a caught pin is held fast through rough play; opening the claw lets it go', async () => {
  const r = await pickUp(armWith('arm-short', 'claw'), 'pin', 0, 0.3);
  assert.ok(r.rose && r.grab.tools[0].joint, 'held fast');
  const close = () => r.limbs.reach('claw', 0);
  r.run(2, i => { close(); r.bot.drive(i < 60 ? 1 : -1, 0); });
  r.run(2, i => { close(); r.bot.drive(0, i < 60 ? 0.5 : -0.5); });
  r.bot.drive(0, 0);
  r.run(3, i => { close(); r.limbs.reach('arm', Math.floor(i / 45) % 2 ? 0.9 : 0, r.shoulder.key); });   // the arm swung up and down fast
  assert.ok(r.toy.translation().y > 3, 'still in the claw after driving, turning and swinging the arm');
  r.run(2, () => r.limbs.reach('claw', Infinity));
  assert.equal(r.grab.tools[0].held, -1, 'opening lets go');
  assert.ok(r.toy.translation().y < 1.6, 'and the pin falls to the floor');
  assert.deepEqual(r.events.map(e => e.split(' ').slice(1).join(' ')), ['grab pin', 'drop pin']);
  r.w.dispose();
});

/** Hold the arm-up button on robot `r` for `seconds` as the test hall watches it: the most steps it strained in a row. */
function holdUp(r, seconds) {
  let count = 0, most = 0;
  r.run(seconds, () => {
    r.limbs.reach('claw', 0);
    r.limbs.reach('arm', 0, r.shoulder.key);
    count = strain(count, { lifting: true, behind: r.limbs.behind(r.shoulder.key), up: r.up() });
    most = Math.max(most, count);
  });
  return most;
}

test('the weight stays real: a held crate tips the long arm\'s robot and strains its servo; the short arm lifts it', async () => {
  const seen = {};
  for (const [arm, dz] of [['arm-short', 0.3], ['arm-long', 0.1]]) {
    const data = armWith(arm, 'gripper'), { place } = await comesDown(data, 1);
    const r = await pickUp(data, 'crate', 0, dz, { height: 1 });
    r.run(1.5, () => { r.limbs.reach('claw', 0); r.limbs.reach('arm', place, r.shoulder.key); });   // set it down again
    seen[arm] = { held: !!r.grab.tools[0].joint, strain: holdUp(r, 3), up: r.up(), y: r.toy.translation().y };
    r.w.dispose();
  }
  console.log(`  ${Object.entries(seen).map(([k, v]) => `${k}: held ${v.held}, strained ${v.strain} steps in a row, stands ${v.up.toFixed(2)}, crate at ${v.y.toFixed(1)}`).join('; ')}`);
  assert.ok(seen['arm-short'].held && seen['arm-short'].strain === 0 && seen['arm-short'].y > 3, 'the short arm holds the crate and lifts it');
  assert.ok(seen['arm-long'].strain >= STRAIN.ticks, 'the long arm strains: too heavy that far out, held or not');
  assert.ok(seen['arm-long'].up < STRAIN.up, 'and the crate\'s weight tips the robot over');
});

test('honest fit: a gripper drops a pin, a claw can\'t hold a crate, fingers closing along a pin never aim at it', async () => {
  const pin = await pickUp(armWith('arm-short', 'gripper'), 'pin', 0, 0.3);
  assert.ok(!pin.rose && pin.grab.tools[0].held < 0, 'the pin falls between the gripper\'s jaws');
  pin.w.dispose();
  for (const dz of [0, 0.3]) {
    const crate = await pickUp(armWith('arm-short', 'claw'), 'crate', 0, dz, { height: 1 });
    assert.ok(!crate.rose && crate.grab.tools[0].held < 0 && !crate.events.some(e => e.includes('grab')), 'a crate is too big for the claw');
    crate.w.dispose();
  }
  // a claw left unturned on the arm closes up and down with the arm out, along a standing pin
  const r = await rig(armWith('arm-short', 'claw', 0));
  r.run(2, () => r.limbs.reach('arm', 1.9, r.shoulder.key));
  const at = r.grab.tools[0].at;
  r.add('pin', [at.x, HALF.pin, at.z + 1]);                              // (clear of the fingers, in their reach)
  r.run(0.5);
  assert.equal(r.grab.target, -1, 'no glow: the fingers would close along it');
  r.w.dispose();
});

test('honest glow: a crate right under a claw never glows (a claw can never hold one); under a gripper it does', async () => {
  for (const [tool, glows] of [['claw', false], ['gripper', true]]) {
    const data = armWith('arm-short', tool), { place, at } = await comesDown(data, 1);
    const r = await rig(data);
    r.run(1, () => r.limbs.reach('claw', Infinity));
    r.add('crate', [at.x, HALF.crate, at.z]);
    let glowed = false;                              // lowered onto the crate, open: did it ever glow?
    r.run(2.5, () => { r.limbs.reach('arm', place, r.shoulder.key); r.limbs.reach('claw', Infinity); glowed ||= r.grab.target === 0; });
    assert.equal(glowed, glows, `${tool}: ${glows ? 'the crate glows' : 'no glow for a crate'} (its knuckles ${r.grab.tools[0].widest.toFixed(2)} apart)`);
    r.w.dispose();
  }
});

test('the glow and the creep: one target, the nearest; the robot creeps only while a toy glows or a lowered claw comes up to one', async () => {
  const r = await rig(armWith('arm-short', 'claw'));
  assert.equal(r.grab.creep, false, 'arm up, nothing near: full speed');
  r.run(2.5, () => r.limbs.reach('arm', Infinity, r.shoulder.key));
  const down = r.grab.tools[0];
  assert.ok(down.at.y - down.ground < 1.5 && r.grab.target < 0, 'the claw is down by the floor, no toy near');
  assert.equal(r.grab.creep, false, 'claw down, no toy near: full speed (no hidden slow rule)');
  const ahead = r.add('pin', [down.at.x, HALF.pin, down.at.z + 4]);
  r.run(0.2);
  assert.ok(r.grab.target < 0 && r.grab.creep, 'claw down, a pin 4 units ahead (not glowing yet): it creeps, so it can stop in time');
  r.run(2.5, () => r.limbs.reach('arm', 1.2, r.shoulder.key));
  const at = r.grab.tools[0].at.clone();
  assert.ok(at.y - r.grab.tools[0].ground > GRAB.low && !r.grab.creep, 'claw up again, the pin out of reach: full speed');
  ahead.setTranslation({ x: at.x + 30, y: HALF.pin, z: at.z }, true);
  const far = r.add('pin', [at.x + 1.2, HALF.pin, at.z]);
  r.add('pin', [at.x - 0.6, HALF.pin, at.z]);
  r.run(0.3);
  assert.equal(r.grab.target, 2, 'the nearer pin glows, only that one');
  assert.equal(r.grab.creep, true, 'a toy glows: it creeps');
  far.setTranslation({ x: at.x + 9, y: HALF.pin, z: at.z }, true);
  r.run(0.1);
  assert.equal(r.grab.target, 2);
  r.w.dispose();
});

test('a child holds ⬆ at full speed towards a pin far ahead with the claw lowered, and lets go when the ring says "close now": it has slowed in time – the pin stands in its mouth and is caught', async () => {
  const data = armWith('arm-short', 'claw'), { place, at } = await comesDown(data, 2);
  const r = await rig(data);
  r.run(2.5, () => { r.limbs.reach('arm', place, r.shoulder.key); r.limbs.reach('claw', Infinity); });
  const pin = r.add('pin', [at.x, HALF.pin, at.z + 12]);
  r.run(0.3);
  let steps = 0, fastest = 0;
  // the hall's drive buttons: full speed, the creep share while the robot creeps
  while (steps < 600 && !r.grab.ready) {
    r.run(STEP, () => r.bot.drive(r.grab.creep ? GRAB.creep : 1, 0));
    fastest = Math.max(fastest, Math.hypot(r.bot.main.linvel().x, r.bot.main.linvel().z));
    steps++;
  }
  assert.ok(fastest > 6, `it went at full speed on the way (${fastest.toFixed(1)} units/s)`);
  assert.ok(r.grab.ready, `the ring said "close now" (after ${steps} steps)`);
  r.bot.drive(0, 0);
  r.run(0.3);                                       // his reaction: he lets go, then presses close
  assert.ok(pin.translation().y > HALF.pin - 0.1, 'the pin still stands');
  assert.ok(closeAndLift(r, pin, HALF.pin), 'and it is caught and lifted');
  r.w.dispose();
});

test('the same steps give the same grab, hold and drop', async () => {
  /** One play: catch a pin, drive and turn with it, let go. Returns every number that matters. */
  async function play() {
    const r = await pickUp(armWith('arm-short', 'claw'), 'pin', 0.15, 0.3);
    r.run(2, i => { r.limbs.reach('claw', 0); r.bot.drive(i < 60 ? 1 : -1, 0.3); });
    r.run(1, () => r.limbs.reach('claw', Infinity));
    const out = { events: r.events, toy: { ...r.toy.translation() }, bot: { ...r.bot.main.translation() } };
    r.w.dispose();
    return out;
  }
  assert.deepEqual(await play(), await play());
});

test('the starter robot as it comes, its claw turned a quarter, lifts standing pins; unturned it lifts none (LESSON-REVIEW S3)', async () => {
  // (driving up to a pin by eye with it: the "aiming by eye" test above)
  /** How many of 9 pins (standing, or lying across its way) a robot lifts, lowered onto them up to 0.4 off. */
  const lifts = async (data, lying) => {
    let n = 0;
    for (const dx of [-0.4, 0, 0.4]) {
      for (const dz of [-0.4, 0, 0.4]) {
        const s = await pickUp(data, 'pin', dx, dz, lying ? { height: 0.6, lying: true } : {});
        n += s.rose ? 1 : 0;
        s.w.dispose();
      }
    }
    return n;
  };
  const unturned = armWith('arm-short', 'claw', 0);
  const [standing, lying, standingUnturned] = [await lifts(starterRobot(), false), await lifts(starterRobot(), true), await lifts(unturned, false)];
  console.log(`  the starter as it comes, lowered onto pins up to 0.4 off: it lifts ${standing} of 9 standing and ${lying} of 9 lying across its way; unturned, ${standingUnturned} of 9 standing`);
  assert.equal(starterRobot().parts.find(p => p.part === 'claw').turn, 1, 'the starter\'s claw comes turned a quarter');
  assert.ok(standing >= 5, 'lowered onto a standing pin up to 0.4 off, it lifts most of them');
  assert.equal(standingUnturned, 0, 'unturned, the fingers close along a standing pin: nothing lifts (the claw grips across)');
});

test('a tentacle arm (a gift part) with a claw on its tip lifts standing pins: it sags under the claw, but holds what it grabs', async () => {
  // (the starter robot with the tentacle in its short arm's place; the claw turned a quarter, as the starter's)
  let n = 0;
  for (const dx of [-0.4, 0, 0.4]) {
    for (const dz of [-0.4, 0, 0.4]) {
      const s = await pickUp(armWith('arm-tentacle', 'claw'), 'pin', dx, dz);
      n += s.rose ? 1 : 0;
      s.w.dispose();
    }
  }
  console.log(`  the tentacle with a claw, lowered onto pins up to 0.4 off: it lifts ${n} of 9`);
  assert.ok(n >= 5, 'lowered onto a standing pin up to 0.4 off, it lifts most of them');
});
