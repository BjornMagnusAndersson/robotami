/* "Start again" in the test hall (B-070): the same program from the same start plays out exactly the same, from the very
   first run. The hall makes a brand-new physics world on entering and on every "start again" (buildHall in
   src/sim/hallworld.js; a world that has run keeps hidden history, so putting things back into it played out
   differently the first two times – the same bowling push knocked 6, then 4, then 5 pins). Real physics in Node:
   - three runs of a program in a row, each after "start again", end with the same pins down, every pin and the robot
     lying in the same places (to 1e-6), from run 1 – for a push that knocks every pin and one that knocks only some;
   - what start again must keep: the gravity he chose, the pens as he left them (down or up); the toys and prizes are
     set out as asked (a lesson's places, the prizes he has won). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import * as physics from '../../src/sim/world.js';
import { buildRobot } from '../../src/parts/build.js';
import { starterRobot } from '../../src/parts/starter.js';
import { clearSpot } from '../../src/sim/robot.js';
import { jetsOf } from '../../src/sim/boost.js';
import { buildHall } from '../../src/sim/hallworld.js';
import { createPower } from '../../src/sim/power.js';
import { createRunner } from '../../src/logic/run.js';
import { stageToys } from '../../src/learn/stage.js';
import { standingHeight } from '../../src/learn/look.js';
import { LAYOUT } from '../../src/scenes/hall.js';

const SECOND = Math.round(1 / physics.STEP);
const KNOCKED = 0.82;                                     // a pin leaning more than this (its up) is knocked, as the lessons count
const forward = squares => ({ b: 'forward', squares });
// Hannes's bowling program (every pin falls) and a push that goes off to one side (a few pins fall: the touchy kind)
const PROGRAMS = { 'through the pins': [forward(5), forward(2), forward(1)], 'a push to one side': [forward(2), forward(3)] };

/**
 * A visit to the hall at the head of the bowling lane, as the game keeps it: the beach ball set out before the robot's
 * nose, a world made on entering and a new one on every start again (the old one freed), the physics step count going on.
 * Returns { now (the world's things: see buildHall), again() }.
 */
async function visit(options = {}) {
  await physics.startPhysics();
  const built = buildRobot(starterRobot(), () => {});
  const start = LAYOUT.lane.start;
  const at = { pos: clearSpot(built, { ...start, pos: [start.pos[0], 0.05, start.pos[2]], area: LAYOUT.spawn.area }, LAYOUT.statics), yaw: start.yaw };
  const staged = stageToys([{ kind: 'ball', at: 'front', ahead: 1.5 }], built, at, LAYOUT.toys, standingHeight);
  const jets = jetsOf(built), reports = [];
  const make = () => buildHall({ physics, hall: LAYOUT, built, at, jets, report: (code, detail) => reports.push(`${code} ${detail}`), staged, ...options });
  let now = make();
  return {
    built, staged, reports, get now() { return now; },
    /** "Start again": a new world, the old one freed. */
    again() { const old = now.w; now = make(); old.dispose(); },
  };
}

/** The hall's pins, the toys that fall. */
const pinsOf = h => h.toys.list.filter(e => e.toy.kind === 'pin');

/** Run a program from where the robot stands to its end, then 8 s more (the pins settle); `ticks` counts the steps on. */
function runProgram(v, blocks, ticks) {
  const { w, bot, limbs, toys } = v.now, power = createPower(v.built.robot);
  bot.power(power.gains);
  const runner = createRunner({
    get main() { return bot.main; }, standing: p => bot.standing(p), reach: limbs.reach,
    drive: (f, t) => bot.drive(f, t, true), lights: () => true, beep: () => true, say: () => true,
  }, () => {});
  runner.start(blocks);
  for (let i = 0; runner.running || i < 8 * SECOND; i++) {
    runner.step();
    w.step();
    bot.remember();
    toys.step(ticks.n++);
  }
}

/** Where everything lies: the robot's pieces and the toys, each as x, y, z and rotation, and how many pins are down. */
function outcome(h) {
  const where = body => { const t = body.translation(), r = body.rotation(); return [t.x, t.y, t.z, r.x, r.y, r.z, r.w]; };
  const pins = pinsOf(h), down = pins.filter(e => { const r = e.body.rotation(); return 1 - 2 * (r.x * r.x + r.z * r.z) < KNOCKED; }).length;
  return { down, robot: where(h.bot.main), toys: h.toys.list.map(e => where(e.body)) };
}

for (const [name, blocks] of Object.entries(PROGRAMS)) {
  test(`the same program ${name}, run three times with start again, ends the same every time – from run 1`, async () => {
    const v = await visit(), ticks = { n: 0 }, runs = [];
    for (let run = 0; run < 3; run++) {
      runProgram(v, blocks, ticks);
      runs.push(outcome(v.now));
      v.again();
    }
    const [first] = runs;
    assert.ok(first.down > 0, `the push knocked some pins (${first.down})`);
    runs.forEach((r, i) => {
      assert.equal(r.down, first.down, `run ${i + 1}: the same pins down (${r.down} / ${first.down})`);
      const apart = Math.max(...[r.robot, ...r.toys].flatMap((p, k) => p.map((n, j) => Math.abs(n - [first.robot, ...first.toys][k][j]))));
      assert.ok(apart < 1e-6, `run ${i + 1}: the robot and every toy end where run 1 left them (${apart.toExponential(1)} apart)`);
    });
    assert.deepEqual(v.reports, [], 'no error codes');
    v.now.w.dispose();
  });
}

test('a new world has what he chose: the gravity, the pens as he left them, the prize he won and a lesson set-out toy in its place', async () => {
  const v = await visit({ planet: 'moon', drawing: false, prizes: ['heavyBall'] });
  for (const again of [false, true]) {
    if (again) v.again();                                  // (the second time round it is the new world's)
    const h = v.now;
    assert.equal(h.w.gravity, physics.PLANETS.moon, 'the world pulls like the Moon');
    assert.equal(h.pens.drawing, false, 'the pens are told to stay up');
    assert.ok(h.toys.list.filter(e => e.toy.prize).every(e => e.away === (e.toy.kind !== 'heavyBall')), 'only the prize he has won is in the hall');
    const ball = h.toys.list.findIndex(e => e.toy.kind === 'ball'), at = h.toys.list[ball].body.translation();
    const [set] = v.staged.filter(s => s.i === ball);
    assert.ok(set && Math.hypot(at.x - set.pos[0], at.z - set.pos[2]) < 1e-6, 'the beach ball lies where the lesson set it out');
  }
  v.now.w.dispose();
});
