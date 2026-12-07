/* Unit tests for Gírval, the gears of a wheel (src/parts/gear.js; chapter 8's prize): a part with a wheel motor may carry
   `gear: 'fast' | 'strong'`; no gear is the wheel as it always was (the same drive, step for step); the build keeps only
   gears it knows on parts that can have one (RA-S06 for the rest, no crash); the save and share codes carry it, and a
   game or a code from before gears loads as it did; Hratt wins a race and loses a pushing match, Sterkt the other way
   round (on the Earth, the Moon and Mars); the power model asks the same of a geared wheel; and he may pick a gear once
   he has finished the hill. Run: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { GEARS, isGear, canGearPart } from '../../src/parts/gear.js';
import { PARTS } from '../../src/parts/registry.js';
import { cleanRobot } from '../../src/parts/robot.js';
import { starterRobot } from '../../src/parts/starter.js';
import { buildRobot } from '../../src/parts/build.js';
import { encodeRobot, decodeRobot, pack, unpack } from '../../src/core/share.js';
import { freshState, upgrade } from '../../src/core/save.js';
import { finished } from '../../src/learn/progress.js';
import { canGear, CHAPTERS } from '../../src/learn/course.js';
import { EXAMPLES } from '../../src/learn/stage.js';
import { createPower } from '../../src/sim/power.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { STEP, PLANETS } from '../../src/sim/world.js';
import { starterRig } from './rig.mjs';

/** Robot `data` with every part of the given kinds geared (no gear: as it is). */
const geared = (data, gear, kinds = ['mover-wheel', 'mover-wheel-big', 'chassis-car3']) => ({
  ...data, parts: data.parts.map(p => (gear && kinds.includes(p.part) ? { ...p, gear } : p)),
});

/** What the build reports while cleaning robot `data`, and the robot it makes. */
function cleaned(data) {
  const reports = [], robot = cleanRobot(data, (code, detail) => reports.push(`${code} ${detail}`));
  return { robot, reports };
}

test('gears: Hratt turns the wheel faster and pushes less, Sterkt turns it slower and pushes more; only a part with a wheel motor can have one', () => {
  assert.deepEqual(Object.keys(GEARS), ['fast', 'strong']);
  assert.ok(GEARS.fast.speed > 1 && GEARS.fast.strength < 1);
  assert.ok(GEARS.strong.speed < 1 && GEARS.strong.strength > 1);
  assert.ok(isGear('fast') && isGear('strong'));
  for (const v of ['', 'turbo', 'toString', '__proto__', 5, null, undefined, {}, ['fast']]) assert.ok(!isGear(v), String(v));
  for (const id of ['mover-wheel', 'mover-wheel-big', 'mover-wheel-monster', 'chassis-car3', 'chassis-car4']) assert.ok(canGearPart(PARTS.get(id)), id);
  for (const id of ['mover-wheel-free', 'brain', 'power-aa', 'servo-disk', 'claw', 'chassis-plate']) assert.ok(!canGearPart(PARTS.get(id)), id);
});

test('the build keeps a gear on a wheel, drops one it doesn\'t know or on a part that has no wheel motor (RA-S06, no crash), and a robot without gears comes out exactly as before', () => {
  const plain = EXAMPLES.racer();
  const none = cleaned(plain);
  assert.deepEqual(none.reports, []);
  assert.ok(none.robot.parts.every(p => !Object.hasOwn(p, 'gear')), 'no gear key when none was saved');
  const strong = cleaned(geared(plain, 'strong', ['mover-wheel']));
  assert.deepEqual(strong.reports, []);
  assert.deepEqual(strong.robot.parts.filter(p => p.gear).map(p => [p.part, p.gear]), [['mover-wheel', 'strong'], ['mover-wheel', 'strong'], ['mover-wheel', 'strong'], ['mover-wheel', 'strong']]);
  assert.deepEqual(cleaned(geared(starterRobot(), 'fast', ['chassis-car3'])).robot.parts[0].gear, 'fast', 'a ready car\'s built-in wheels too (the root part)');
  // a gear that is nothing we know, or on a part that can't have one
  for (const bad of ['turbo', '', 5, null, true, {}, 'FAST', 'fast ']) {
    const out = cleaned({ ...plain, parts: plain.parts.map(p => (p.part === 'mover-wheel' ? { ...p, gear: bad } : p)) });
    assert.ok(out.robot.parts.every(p => !Object.hasOwn(p, 'gear')), `${JSON.stringify(bad)} is dropped`);
    assert.ok(out.reports.length > 0 && out.reports.every(r => r.startsWith('RA-S06 gear:mover-wheel')), `${JSON.stringify(bad)}: reported (${out.reports[0]})`);
    assert.equal(out.robot.parts.length, plain.parts.length, 'the part itself stays');
    assert.doesNotThrow(() => buildRobot({ ...plain, parts: plain.parts.map(p => (p.part === 'mover-wheel' ? { ...p, gear: bad } : p)) }, () => {}));
  }
  const brain = cleaned(geared(plain, 'fast', ['brain', 'power-aa', 'chassis-plate']));
  assert.ok(brain.robot.parts.every(p => !p.gear), 'a brain, a battery and a plate have no wheel motor');
  assert.equal(brain.reports.length, 3);
  const free = cleaned(geared({ ...EXAMPLES.cart() }, 'strong', ['mover-wheel-free']));
  assert.ok(free.robot.parts.every(p => !p.gear), 'a free wheel has no motor to gear');
});

test('the wheel motors read the gear: the body of a geared wheel is built as before, and its joint says which gear it has', () => {
  const built = buildRobot(geared(EXAMPLES.racer(), 'fast', ['mover-wheel']), () => assert.fail('nothing is reported'));
  const wheels = built.bodies.filter(b => b.joint?.link.joint === 'motor');
  assert.equal(wheels.length, 4);
  assert.ok(wheels.every(b => b.joint.gear === 'fast'));
  const plain = buildRobot(EXAMPLES.racer(), () => {}).bodies.filter(b => b.joint?.link.joint === 'motor');
  assert.ok(plain.every(b => !Object.hasOwn(b.joint, 'gear')), 'no gear, no key');
});

/** A car drives straight for `seconds` and where its wheels' middle is then, in units from where it started. */
async function distance(data, seconds, planet = 'earth') {
  const rig = await starterRig({ data, pos: [0, 0.05, 0], yaw: 0 });
  rig.w.setGravity(PLANETS[planet]);
  const start = rig.pose();
  for (let i = 0; i < seconds / STEP; i++) { rig.bot.drive(1, 0, false); rig.w.step(); }
  const p = rig.pose();
  return Math.hypot(p.x - start.x, p.z - start.z);
}

/** The seconds a car takes to cover the race of chapter 8's lesson (13 squares of 2 units), or 99 when it does not in 14. */
async function race(data, planet = 'earth') {
  const rig = await starterRig({ data, pos: [0, 0.05, 0], yaw: 0 });
  rig.w.setGravity(PLANETS[planet]);
  const start = rig.pose();
  for (let i = 0; i < 14 / STEP; i++) {
    rig.bot.drive(1, 0, false);
    rig.w.step();
    const p = rig.pose();
    if (Math.hypot(p.x - start.x, p.z - start.z) >= 26) return (i + 1) * STEP;
  }
  return 99;
}

test('the race: on Earth, the Moon and Mars Hratt crosses the 13 squares first, the plain wheel next, Sterkt last (Sterkt takes about half as long again)', async () => {
  for (const planet of Object.keys(PLANETS)) {
    const [fast, plain, strong] = [await race(geared(EXAMPLES.racer(), 'fast'), planet), await race(EXAMPLES.racer(), planet), await race(geared(EXAMPLES.racer(), 'strong'), planet)];
    assert.ok(fast < plain - 0.08, `${planet}: Hratt ${fast.toFixed(2)} s beats the plain wheel ${plain.toFixed(2)} s`);
    assert.ok(strong > plain * 1.3, `${planet}: Sterkt ${strong.toFixed(2)} s is far slower than ${plain.toFixed(2)} s`);
  }
});

test('the ready car\'s own wheels take a gear too: three seconds on, Hratt has gone furthest and Sterkt the least', async () => {
  const [fast, plain, strong] = [await distance(geared(starterRobot(), 'fast'), 3), await distance(starterRobot(), 3), await distance(geared(starterRobot(), 'strong'), 3)];
  assert.ok(fast > plain && plain > strong * 1.3, `${fast.toFixed(1)} > ${plain.toFixed(1)} > ${strong.toFixed(1)}`);
});

/** The hill's crates (the lesson's three, then two more further up the slope) as [x, z]. */
const CRATES = [[11.9, 8.6], [14.1, 8.6], [13, 6.2], [11.9, 3.8], [14.1, 3.8]];

/** Hannes's little car made as the child fixes it: two Hjól more on the front sockets and a Lóð over them. */
function fixedCar() {
  const data = EXAMPLES.littleCar(), battery = data.wires[0].from;
  data.parts.push({ n: 20, part: 'mover-wheel', on: [1, 'left-front'], turn: 0 }, { n: 21, part: 'mover-wheel', on: [1, 'right-front'], turn: 0 }, { n: 22, part: 'ballast', on: [1, 'top-front-left'], turn: 0 });
  data.wires.push({ from: battery, to: 20 }, { from: battery, to: 21 });
  return data;
}

/** How many of `n` crates a car carries over the hill's top in at most 30 seconds, with the arrow held down all the way. */
async function overTheHill(data, n, planet = 'earth') {
  const start = LAYOUT.climb.start.pos;
  const rig = await starterRig({ data, statics: LAYOUT.statics, pos: [start[0], 0.05, start[2]], yaw: Math.PI, toys: CRATES.slice(0, n).map(at => ({ kind: 'crate', pos: [at[0], 1, at[1]] })) });
  rig.w.setGravity(PLANETS[planet]);
  const over = () => rig.toys.filter(t => t.body.translation().z < -8).length;
  for (let i = 0; i < 30 / STEP && over() < n; i++) { rig.bot.drive(1, 0, false); rig.w.step(); rig.grab?.step(); }
  return over();
}

test('the hill with a heavy load: five crates are too much for the plain wheels and for Hratt, and Sterkt pushes all five over; with the lesson\'s three the plain car does it, Hratt cannot', async () => {
  const five = { fast: await overTheHill(geared(fixedCar(), 'fast'), 5), plain: await overTheHill(fixedCar(), 5), strong: await overTheHill(geared(fixedCar(), 'strong'), 5) };
  const three = { fast: await overTheHill(geared(fixedCar(), 'fast'), 3), plain: await overTheHill(fixedCar(), 3), strong: await overTheHill(geared(fixedCar(), 'strong'), 3) };
  assert.ok(five.strong >= 2 && five.plain <= 1 && five.fast <= 1, `five crates: ${JSON.stringify(five)}`);
  assert.equal(five.strong, 5);
  assert.deepEqual(three, { fast: 0, plain: 3, strong: 3 });
});

test('the hill on the Moon and Mars: Sterkt never carries fewer crates than the plain wheel (a light world grips less, so it is not always more)', async () => {
  for (const planet of ['moon', 'mars']) {
    const plain = await overTheHill(fixedCar(), 3, planet), strong = await overTheHill(geared(fixedCar(), 'strong'), 3, planet);
    assert.ok(strong >= plain, `${planet}: ${plain} plain, ${strong} Sterkt`);
  }
});

test('the power model asks the same of a geared wheel: the wheel works as hard as it is told to drive, so the battery, its fuse and the sag are the same with Hratt, Sterkt or none', async () => {
  const ran = async data => {
    const rig = await starterRig({ data, pos: [0, 0.05, 0], yaw: 0 }), power = createPower(data);
    power.plug(data.wires);
    const log = [];
    for (let i = 0; i < 8 / STEP; i++) {
      rig.bot.drive(1, 0, false);
      if (power.step(n => rig.bot.work(n))) rig.bot.power(power.gains);
      rig.w.step();
      log.push(power.sources.map(s => s.load), [...power.gains.values()], power.events.map(e => `${e.kind}${e.n}`));
    }
    return JSON.stringify(log);
  };
  const plain = await ran(fixedCar());
  assert.equal(await ran(geared(fixedCar(), 'strong')), plain);
  assert.equal(await ran(geared(fixedCar(), 'fast')), plain);
});

test('a gear is saved with the robot, and an old save (no gears) loads as it was', () => {
  const state = freshState();
  state.robots = [{ ...EXAMPLES.racer(), id: 'r1' }, { ...geared(EXAMPLES.racer(), 'strong'), id: 'r2' }, { ...geared(EXAMPLES.racer(), 'turbo'), id: 'r3' }];
  const back = upgrade(JSON.parse(JSON.stringify(state)));
  assert.ok(back.robots[0].parts.every(p => !('gear' in p)), 'an old robot has none');
  assert.deepEqual(back.robots[1].parts.filter(p => p.gear).map(p => p.gear), ['strong', 'strong', 'strong', 'strong']);
  assert.equal(back.robots[2].parts.find(p => p.part === 'mover-wheel').gear, 'turbo', 'the save keeps what it doesn\'t know (a newer game may)');
  assert.ok(cleaned(back.robots[2]).robot.parts.every(p => !p.gear), 'the build leaves it off');
});

test('a share code carries the gears; a code from before gears loads; a game from before gears reads the fields it knows and passes the gear over', async () => {
  const mixed = geared(EXAMPLES.racer(), 'fast', ['mover-wheel']);
  mixed.parts.find(p => p.n === 2).gear = 'strong';
  const code = await decodeRobot(await encodeRobot(mixed));
  assert.deepEqual(code.parts.map(p => p.gear), [undefined, 'strong', 'fast', 'fast', 'fast', undefined, undefined], 'each wheel keeps its own');
  assert.deepEqual(code.parts.map(({ gear, ...p }) => p), (await decodeRobot(await encodeRobot(EXAMPLES.racer()))).parts, 'and nothing else changes');
  // the ready car's own wheels are the root part: its line has the personality field in front of the gear
  const root = await decodeRobot(await encodeRobot({ ...geared(starterRobot(), 'strong'), id: 'x' }));
  assert.equal(root.parts[0].gear, 'strong');
  assert.equal(root.personality, 'cheerful', 'the personality still sits where it did');
  // a code from before gears: no such field anywhere
  const old = await decodeRobot(await encodeRobot(EXAMPLES.racer()));
  assert.ok(old.parts.every(p => !('gear' in p)));
  // a game from before gears reads at most ten fields a line (the tenth: the root's personality): cut each line there
  const before = pack(mixed).split('|')[0].split(';').map(line => line.split(',').slice(0, 10).join(',').replace(/,+$/, '')).join(';');
  assert.equal(before.includes('fast') || before.includes('strong'), false, 'the gear is past the fields an old game reads');
  assert.equal(pack(mixed).split(';')[1].split(',').length, 11, 'one field more: the gear, after the empty personality');
  // a gear this game doesn't know travels and is left off when the robot is built
  const odd = await decodeRobot(await encodeRobot(geared(EXAMPLES.racer(), 'turbo', ['mover-wheel'])));
  assert.equal(odd.parts[1].gear, 'turbo');
  assert.ok(cleaned(odd).robot.parts.every(p => !p.gear));
  // damaged: not an id → no gear
  const text = pack(mixed).replace(/fast/g, 'Fa$t');
  assert.ok(unpack(text).parts.every(p => !('gear' in p) || p.gear === 'strong'));
});

test('Gírval is chapter 8\'s prize: he may pick a gear once he has finished the hill (c8-hill), not before – read from his progress, so an old save that finished it has it, and a damaged one doesn\'t break', () => {
  assert.equal(CHAPTERS.find(c => c.prize === 'gear')?.id, 'hjolin');
  const fresh = freshState();
  assert.ok(!canGear(fresh), 'a new game: not yet');
  finished(fresh.learning, 'c8-grip', '2026-12-07');
  assert.ok(!canGear(fresh), 'another lesson of the chapter: not yet');
  finished(fresh.learning, 'c8-hill', '2026-12-07');
  assert.ok(canGear(fresh), 'the hill: his');
  const old = upgrade({ robots: [], learning: { lessons: { 'c8-hill': { t: 1, d: '2026-12-07' } } } });
  assert.ok(canGear(old), 'a save that finished the hill has it at once');
  for (const learning of [undefined, null, 'x', [], { lessons: 'x' }, { lessons: { 'c8-hill': 'x' } }]) {
    assert.ok(!canGear(upgrade({ robots: [], learning })), `a save with learning ${JSON.stringify(learning)}: not his, no crash`);
  }
});
