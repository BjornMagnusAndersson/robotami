/* Drawing with the Pennaarmur (src/sim/pen.js, the part in src/parts/tool.js, the block in src/logic/run.js), with real
   physics and the power model in Node – the way a child plays it:
   - put on the 3-wheeler's front (or turned a quarter on its side) and told to draw, its pen comes down until the nib
     touches the floor, and stays on it while the robot drives and turns;
   - Aftur 4 × [⬆ 2, ↻] draws four equal sides, each 2 squares long, at right angles, that close where they began (the nib
     swings round the corners: it is in front of the wheels) – and the robot lands where it would without a pen (within
     an eighth of a square);
   - a pen block lifts the pen (no line) and puts it down again (a line);
   - weird builds behave: upside down on the head, or on a side not turned, the nib never reaches the floor and the pen
     says so after the robot has driven a little; without a wire it never comes down and says that; nothing goes wild;
   - it waits for chapter 4 (Endurtekning) before it is in his tray.
   Run: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { PARTS } from '../../src/parts/registry.js';
import { starterRobot } from '../../src/parts/starter.js';
import { buildRobot } from '../../src/parts/build.js';
import { createWorld, STEP } from '../../src/sim/world.js';
import { addRobot } from '../../src/sim/robot.js';
import { createLimbs } from '../../src/sim/limbs.js';
import { createPower } from '../../src/sim/power.js';
import { createPens, PEN } from '../../src/sim/pen.js';
import { createRunner, SQUARE } from '../../src/logic/run.js';
import { cleanProgram } from '../../src/logic/program.js';
import { WAITS, keptBack } from '../../src/rewards/gifts.js';
import { EXAMPLES } from '../../src/learn/stage.js';
import { BUILDS, withPen, squareRow } from '../builds.mjs';

const SECOND = Math.round(1 / STEP);

/**
 * Robot `data` on a big flat floor with its power, its limbs, its pens (told to draw) and a block runner wired the way
 * the lab does it. Returns { bot, pens, runner, steps(n, each), run(blocks, each) }: each(i) is called after every step.
 * @param {SavedRobot} data
 */
async function penRig(data) {
  const w = await createWorld();
  w.addFloor(400, 400);
  const built = buildRobot(data, () => {});
  const bot = addRobot(w, built, { pos: [0, 0.05, 0] });
  const limbs = createLimbs(bot, built, STEP), power = createPower(built.robot), pens = createPens(w, bot, built, STEP);
  bot.power(power.gains);
  pens.down(true);
  const runner = createRunner({
    get main() { return bot.main; },
    standing: bot.standing, reach: limbs.reach,
    drive: (f, t) => bot.drive(f, t, true),
    lights: () => true, beep: () => true,
    pen(down) { pens.down(down); return pens.there; },
  }, (code, detail) => assert.fail(`${code} ${detail}`));
  /** One physics step as the lab takes it: the program, the power, the world, then the pens. */
  function step() {
    runner.step();
    if (power.step(bot.work)) bot.power(power.gains);
    w.step();
    pens.step();
  }
  return {
    bot, pens, runner,
    /** Run n steps, calling each(i) after every one. */
    steps(n, each = () => {}) { for (let i = 0; i < n; i++) { step(); each(i); } },
    /** Run a program to its end (at most 60 s), calling each() after every step. Returns the steps it took. */
    run(blocks, each = () => {}) {
      runner.start(blocks);
      let n = 0;
      while (runner.running && n < 60 * SECOND) { step(); each(); n++; }
      assert.ok(!runner.running, 'the program ran to its end');
      return n;
    },
  };
}

test('the Pennaarmur is a part like any other, and waits for chapter 4 (Endurtekning) before it is in his tray', () => {
  const def = PARTS.get('pen-arm');
  assert.equal(def.family, 'tool');
  assert.equal(def.links[def.pen.link].joint, 'pen', 'its own joint kind: the arm buttons never move it');
  assert.equal(WAITS['pen-arm'], 'endurtekning');
  assert.equal(keptBack([], new Set(['orka', 'kastvelin', 'vinnur']), 'pen-arm'), true, 'kept back');
  assert.equal(keptBack([], new Set(['endurtekning']), 'pen-arm'), false, 'his once the chapter has begun');
});

test('on the front, or turned a quarter on a side, the pen comes down until its nib touches the floor and stays there while the robot drives and turns', async () => {
  for (const make of [BUILDS.penCar, BUILDS.sidePen, EXAMPLES.pen]) {
    const robot = make(), rig = await penRig(robot), [pen] = rig.pens.pens;
    assert.ok(pen.reaches, `${robot.id}: its nib reaches the floor`);
    rig.steps(SECOND / 2);
    assert.ok(pen.touching, `${robot.id}: down within half a second`);
    assert.ok(Math.abs(pen.point.y) < 0.02, `${robot.id}: on the floor (${pen.point.y.toFixed(3)})`);
    let touched = 0, all = 0;
    rig.run([{ b: 'forward', squares: 2 }, { b: 'turn', dir: 'left', amount: 'quarter' }, { b: 'back', squares: 1 }], () => { all++; if (pen.touching) touched++; });
    assert.ok(touched / all > 0.98, `${robot.id}: it drew all the way (${touched} of ${all} steps)`);
    assert.ok(!rig.bot.isWild());
  }
});

test('Aftur 4 × [⬆ 2, ↻] with the pen down draws four equal sides at right angles that close where they began – and the robot lands where it would without a pen (within an eighth of a square)', async () => {
  const rig = await penRig(BUILDS.penCar()), [pen] = rig.pens.pens, at = { x: 0, z: 0 };
  rig.steps(SECOND / 2);
  const start = { ...pen.point }, sides = [];
  let side = null;
  rig.run(squareRow(), () => {
    const forward = rig.runner.block?.b === 'forward';
    if (forward && !side) sides.push(side = { from: { ...pen.point }, to: null, dry: 0 });
    if (side) { side.to = { ...pen.point }; if (!pen.touching) side.dry++; }
    if (!forward) side = null;
  });
  assert.equal(sides.length, 4);
  const ways = sides.map(({ from, to }) => ({ x: to.x - from.x, z: to.z - from.z, d: Math.hypot(to.x - from.x, to.z - from.z) }));
  for (const [i, w] of ways.entries()) {
    assert.ok(Math.abs(w.d - 2 * SQUARE) < 0.15, `side ${i + 1} is 2 squares long (${w.d.toFixed(2)})`);
    assert.equal(sides[i].dry, 0, `side ${i + 1} is drawn all along`);
    const next = ways[(i + 1) % 4];
    assert.ok(Math.abs((w.x * next.x + w.z * next.z) / (w.d * next.d)) < 0.05, `sides ${i + 1} and ${(i + 1) % 4 + 1} meet at a right angle`);
  }
  assert.ok(Math.hypot(pen.point.x - start.x, pen.point.z - start.z) < 0.3, `it closes where it began (${pen.point.x.toFixed(2)}, ${pen.point.z.toFixed(2)})`);
  rig.bot.standing(at);
  const plain = await penRig(starterRobot()), there = { x: 0, z: 0 };
  plain.steps(SECOND / 2);
  plain.run(squareRow());
  plain.bot.standing(there);
  assert.ok(Math.hypot(at.x - there.x, at.z - there.z) < 0.25, `the pen hardly changes about where the robot goes (${at.x.toFixed(3)}, ${at.z.toFixed(3)} vs ${there.x.toFixed(3)}, ${there.z.toFixed(3)})`);
});

test('a pen block lifts the pen (no line) and puts it down again (a line); a saved pen block keeps its way', async () => {
  const rig = await penRig(BUILDS.penCar()), [pen] = rig.pens.pens, drew = [];
  rig.steps(SECOND / 2);
  rig.run([{ b: 'pen', down: false }, { b: 'forward', squares: 1 }, { b: 'pen', down: true }, { b: 'forward', squares: 1 }], () => {
    if (rig.runner.block?.b === 'forward') drew.push(pen.touching);
  });
  const half = drew.length / 2;
  assert.ok(drew.slice(0, half).every(t => !t), 'lifted: no line');
  assert.ok(drew.slice(-half / 2).every(Boolean), 'down again: a line');
  assert.deepEqual(cleanProgram([{ b: 'pen', down: true }, { b: 'pen' }, { b: 'pen', down: 'yes' }]), [{ b: 'pen', down: true }, { b: 'pen', down: false }, { b: 'pen', down: false }]);
});

test('weird pens behave: upside down on the head or unturned on a side the nib never reaches the floor, without a wire the pen never comes down – each says why once the robot has driven a little, and nothing goes wild', async () => {
  const unwired = { ...withPen('unwired-pen', [1, 'front'], 0) };
  unwired.wires = unwired.wires.filter(w => w.to !== 7);
  for (const [robot, why] of [[withPen('head-pen', [2, 'top'], 0), 'high'], [withPen('flat-side-pen', [1, 'left'], 0), 'high'], [unwired, 'power']]) {
    const rig = await penRig(robot), [pen] = rig.pens.pens, said = [];
    rig.steps(SECOND / 2);
    rig.run([{ b: 'forward', squares: 2 }, { b: 'turn', dir: 'right', amount: 'quarter' }, { b: 'forward', squares: 1 }], () => {
      assert.ok(!pen.touching, `${robot.id}: no line`);
      if (rig.pens.dry) said.push(rig.pens.dry);
    });
    assert.equal(pen.reaches, why === 'power', `${robot.id}: its nib ${why === 'power' ? 'would reach' : 'can not reach'} the floor`);
    assert.deepEqual(said, [why], `${robot.id}: it says why, once`);
    assert.ok(!rig.bot.isWild(), robot.id);
  }
  assert.ok(PEN.dry < 3 * SQUARE);
});
