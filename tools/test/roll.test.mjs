/* The hill's rolling marks (src/sim/roll.js, LAYOUT.roll; lesson 63 "Hærra upp, lengra"), in real physics: a robot set on one of
   three marks up the ramp hill's back slope is held still, let go with one press, rolls down onto the sand and stops – the
   higher the mark, the farther, for Hannes's free cart and for robots a child built with wheels that hold (the let-go frees
   their motors). Also the imperfect tries: driving instead of letting go, a long robot, a robot set on another mark while
   it rolls, a mark tapped that the lesson keeps asleep. The lesson itself is played through the real session (lessonrig). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { buildRobot } from '../../src/parts/build.js';
import { createWorld, STEP } from '../../src/sim/world.js';
import { addRobot } from '../../src/sim/robot.js';
import { addHill, markAt, createRoll } from '../../src/sim/roll.js';
import { frontOf, frontOn } from '../../src/sim/measure.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { LESSONS, CHAPTERS } from '../../src/learn/course.js';
import { EXAMPLES } from '../../src/learn/stage.js';
import { BUILDS } from '../builds.mjs';
import { setUp, play } from './lessonrig.mjs';

const ROLL = LAYOUT.roll;

/**
 * A robot in the hall (its walls, hill and toys), the hill's physics and watch: { set(i), go(), drive(), seconds(s), watch,
 * roll – the watch's last events, bot, spot() – where its front is, wild() }. The looks the watch sees are the game's: the mark
 * the robot is held on, whether its wheels are told to turn, where its front is.
 */
async function visit(data) {
  const w = await createWorld();
  w.addStatics(LAYOUT.statics);
  const built = buildRobot(data, () => {});
  const bot = addRobot(w, built, { pos: [0, 0.05, 10], yaw: Math.PI });
  const hill = addHill(bot, ROLL), watch = createRoll(ROLL), { ahead } = frontOf(built);
  const look = { tick: 0, mark: -1, rolling: -1, going: false, fx: 0, fz: 0 }, front = { x: 0, z: 0 }, events = [];
  /** One physics step: the sand, the world, the watch's look. */
  const step = () => {
    hill.step();
    w.step();
    frontOn(bot.main, ahead, front);
    Object.assign(look, { tick: look.tick + 1, mark: hill.mark, rolling: hill.from, going: bot.going, fx: front.x, fz: front.z });
    const e = watch.see(look);
    if (e) events.push(e);
  };
  for (let i = 0; i < 30; i++) step();
  return {
    bot, watch, hill, events, look,
    /** A tap on mark i: the robot is set on it, held. */
    set(i) {
      const at = markAt(ROLL, i);
      bot.reset(at.pos, at.yaw, at.pitch);
      hill.clear();
      hill.hold(i);
      step();
    },
    /** The let-go button. */
    go() { hill.letGo(); },
    /** An arrow pressed: forward at full speed. */
    drive() { hill.drive(); bot.drive(1, 0); },
    /** Physics for `s` seconds. */
    seconds(s) { for (let i = 0; i < s / STEP; i++) step(); },
    wild: () => bot.isWild(),
    leave: () => w.dispose(),
  };
}

/** Robot `data` set on mark i, held for a second, let go, and watched until the watch has measured the roll (at most 12 s). */
async function rollFrom(data, i) {
  const v = await visit(data);
  v.set(i);
  v.seconds(1);
  const held = v.bot.main.translation(), still = { ...held };
  v.go();
  for (let n = 0; n < 12 / STEP && v.watch.state !== 'measured' && !v.wild(); n++) v.seconds(STEP);
  const out = { units: v.watch.units, squares: v.watch.squares, state: v.watch.state, mark: v.watch.mark, wild: v.wild(), at: v.bot.main.translation(), still, held, events: v.events };
  v.leave();
  return out;
}

test('a free-wheel cart set on the three marks and let go rolls down the back slope onto the sand: the higher the mark, the farther – 1, 2 and 3 squares – and it stops before the back wall', async () => {
  const runs = [];
  for (const i of [0, 1, 2]) runs.push(await rollFrom(BUILDS.freeCart(), i));
  console.log(`  the cart from the low, middle and top mark: ${runs.map(r => `${r.units.toFixed(1)} units (${r.squares} sq)`).join(', ')} past the slope's foot`);
  for (const r of runs) {
    assert.ok(r.state === 'measured' && !r.wild, 'every roll is measured');
    assert.ok(Math.abs(r.at.x - ROLL.x) < 1.2, `it rolls straight down the middle (x ${r.at.x.toFixed(2)})`);
    assert.ok(r.at.z - 2 > ROLL.sand.z[1], 'and stops before the back wall');
  }
  assert.deepEqual(runs.map(r => r.mark), [0, 1, 2]);
  assert.ok(runs[0].units < runs[1].units - 1 && runs[1].units < runs[2].units - 1, 'each mark is clearly farther than the one below');
  assert.deepEqual(runs.map(r => r.squares), [1, 2, 3], 'the tape counts one, two and three squares');
  for (const r of runs) assert.deepEqual(r.events, ['held', 'go', 'measured'], 'the watch: held, let go, measured');
});

test('held on a mark the robot does not move – not sink, creep or roll – however long it waits; the let-go button is what sets it rolling', async () => {
  const v = await visit(BUILDS.freeCart());
  v.set(1);
  const at = { ...v.bot.main.translation() };
  v.seconds(4);
  const now = v.bot.main.translation();
  assert.ok(Math.hypot(now.x - at.x, now.y - at.y, now.z - at.z) < 1e-6 && v.hill.mark === 1 && v.bot.frozen, `still where it was set (${v.bot.main.translation().z.toFixed(2)})`);
  assert.deepEqual(v.events, ['held'], 'waiting is no roll');
  v.go();
  v.seconds(1);
  assert.ok(v.bot.main.translation().z < at.z - 1 && v.hill.mark === -1 && !v.bot.frozen, 'let go: it rolls down');
  v.leave();
});

test('a robot a child built with motor wheels that hold also rolls when it is let go (the let-go frees its motors), farther from a higher mark – and the motors hold again when he drives', async () => {
  for (const name of ['plateCar', 'car4', 'boxCar', 'bigWheelCar']) {
    const runs = [];
    for (const i of [0, 1, 2]) runs.push(await rollFrom(BUILDS[name](), i));
    console.log(`  ${name}: ${runs.map(r => `${r.units.toFixed(1)}`).join(', ')} units`);
    assert.ok(runs.every(r => r.state === 'measured' && !r.wild && r.units > 0.5), `${name}: every roll is measured, none goes wild`);
    assert.ok(runs[0].units < runs[1].units && runs[1].units < runs[2].units, `${name}: the higher the mark, the farther`);
    for (const r of runs) assert.ok(r.at.z > ROLL.sand.z[1] + 1.5, `${name}: it stops before the back wall (${r.at.z.toFixed(1)})`);
  }
  const v = await visit(BUILDS.boxCar());
  v.set(0);
  v.go();
  v.seconds(6);
  const was = v.bot.main.translation().z;
  v.drive();
  v.seconds(1.5);
  assert.ok(v.bot.main.translation().z < was - 3, 'after the roll the arrows drive it again: the motors take hold');
  v.leave();
});

test('imperfect tries: driving instead of letting go spoils the roll (nothing is measured), and a mark tapped again – or another one – begins afresh', async () => {
  const v = await visit(BUILDS.boxCar());
  v.set(2);
  v.seconds(0.5);
  v.drive();
  v.seconds(0.1);
  assert.ok(v.watch.state === 'spoilt' && !v.events.includes('measured'), 'he pressed forward while it was held: spoilt');
  v.hill.drive();
  v.bot.drive(0, 0);
  v.seconds(8);
  assert.ok(!v.events.includes('measured') && v.watch.state === 'spoilt', 'and the roll is never measured');
  v.set(0);
  v.go();
  v.seconds(0.4);
  v.set(1);                                              // set on another mark while it rolls: that roll is dropped
  assert.equal(v.watch.state, 'held');
  v.go();
  for (let n = 0; n < 12 / STEP && v.watch.state !== 'measured'; n++) v.seconds(STEP);
  assert.ok(v.watch.state === 'measured' && v.watch.mark === 1, 'a new roll from the middle mark is measured on its own');
  v.leave();
});

test('a long robot (the starter with a long arm) set on the top mark stops before the back wall too; tapping a mark twice is harmless', async () => {
  const r = await rollFrom(EXAMPLES.longReach(), 2);
  assert.ok(r.state === 'measured' && !r.wild && r.at.z > ROLL.sand.z[1], `it rolled and stopped (${r.at.z.toFixed(1)})`);
  const v = await visit(BUILDS.freeCart());
  v.set(0);
  v.set(0);
  v.go();
  for (let n = 0; n < 12 / STEP && v.watch.state !== 'measured'; n++) v.seconds(STEP);
  assert.equal(v.watch.state, 'measured');
  v.leave();
});

test('the hill\'s marks are part of the course: chapter 9\'s second station, the hall has the marks\' layout on its back slope, free of the throwing corner and the hill\'s own sides', () => {
  const orka = CHAPTERS.find(c => c.id === 'orka');
  assert.deepEqual(orka.lessons.map(l => l.id), ['c9-path', 'c9-hill', 'c9-hot', 'c9-many', 'c9-sun'], 'between the plug and the lightning pack');
  assert.ok(LESSONS.get('c9-hill').stage.tools.hill);
  const [lo, mid, hi] = ROLL.marks;
  assert.ok(lo.y < mid.y && mid.y < hi.y && lo.z < mid.z && mid.z < hi.z, 'three marks up the slope, low to high');
  assert.ok(hi.y < LAYOUT.hill.height && lo.y > 0.2, 'on the slope, under the hill\'s flat top');
  const [x0, x1] = ROLL.sand.x;
  for (const ring of LAYOUT.throwing.rings) assert.ok(ring.at[0] + ring.r < x0 || ring.at[0] - ring.r > x1 || ring.at[1] > ROLL.foot + 0.5 || ring.at[1] < ROLL.sand.z[1], 'no throwing ring on the sand');
  assert.ok(LAYOUT.throwing.rack.x + LAYOUT.throwing.rack.width / 2 < x0, 'the ball rack stands beside the hill');
  for (const bin of LAYOUT.throwing.bins) assert.ok(bin.at[0] + bin.r < x0, 'and the bins by the wall');
  for (const t of LAYOUT.toys) assert.ok(!(t.pos[0] > x0 - 1 && t.pos[0] < x1 + 1 && t.pos[2] < ROLL.foot + 1 && t.pos[2] > ROLL.sand.z[1] - 1), `the ${t.kind} at ${t.pos} is not on the sand`);
});

test('lesson 63 in the real session: the guess first, then only the low mark wakes, the cart is set on it and the let-go button wakes; three rolls, the last tapes all stay on the sand', async () => {
  const s = setUp(LESSONS.get('c9-hill'), { guess: 'further' });
  assert.equal(s.lesson.record.predict.answer, 'further');
  await play(s, [['mark', 1], ['mark', 2], ['letgo'], ['drive', 1, 0, 0.5]]);
  assert.deepEqual(s.refused, ['mark', 'mark', 'letgo'], 'only the low mark is awake: the others sleep, no let-go before the cart is set');
  assert.equal(s.lesson.step.say, 'low');
  await play(s, [['mark', 0]]);
  assert.equal(s.lesson.step.say, 'let', 'the cart is on the mark: now the let-go button');
  await play(s, [['mark', 0], ['drive', 1, 0, 0.3]]);
  assert.deepEqual(s.refused.slice(3), ['mark'], 'nothing else is awake – not the mark again');
  await play(s, [['letgo'], ['drive', 0, 0, 8]]);
  assert.ok(s.said.includes('lessons.c9-hill.steps.lowDone') && s.lesson.step.say === 'high', 'the first roll is measured: Hannes says so – then the top mark');
  await play(s, [['mark', 2], ['letgo'], ['drive', 0, 0, 8], ['mark', 1], ['letgo'], ['drive', 0, 0, 8]]);
  s.hall?.leave();
  assert.ok(s.done && s.done.result === 'further' && s.lesson.guessed, 'done: he guessed further, and it rolled further');
  assert.equal(s.refused.length, 4, 'nothing more was refused');
});

test('lesson 63: the whole solve script plays (the cart from the low, top and middle marks), nothing refused', async () => {
  const s = setUp(LESSONS.get('c9-hill'));
  await play(s);
  s.hall?.leave();
  assert.deepEqual(s.refused, []);
  assert.ok(s.done);
});
