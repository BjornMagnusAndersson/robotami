/* Unit tests for the assembly show (src/scenes/assembly.js): its plan (order, timing, the same every time) and the
   show itself, played here without a screen on a really built robot – every part ends exactly where the robot was
   built with it, also after a skip; parts that are not being added are left alone; the calm version has no flights;
   the helper arms never get an impossible angle and reach every spot a show sends them to. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, Vector3 } from 'three/webgpu';
import '../../src/parts/index.js';
import { buildRobot } from '../../src/parts/build.js';
import { starterRobot } from '../../src/parts/starter.js';
import { helperArms } from '../../src/scenes/helper-arms.js';
import { createAssembly, planAssembly, SHOW, CALM } from '../../src/scenes/assembly.js';
import { reachBelow } from '../../src/sim/robot.js';
import { bases, newRobot } from '../../src/workshop/garage.js';
import { BUILDS } from '../builds.mjs';

const FRAME = 1 / 60;
// thirty rack slots like the bay's: fifteen in the left back corner, then fifteen in the right
const SLOTS = Array.from({ length: 30 }, (_, i) => [i < 15 ? -18 : 18, -6 + (i % 15 / 3 | 0) * 3.7, -13]);

/** A stage with the starter robot standing on a turned turntable. Returns { stage, helpers, built, table, pieces }. */
function setUp() {
  const helpers = helperArms(-9), stage = createAssembly({ helpers, slots: SLOTS });
  const built = buildRobot(starterRobot(), (code, detail) => assert.fail(`${code} ${detail}`));
  const table = new Group();
  table.rotation.y = -0.5;
  table.add(built.group);
  const pieces = [];
  built.group.traverse(o => { if (o.userData.n) pieces.push(o); });
  return { stage, helpers, built, table, pieces };
}

/** Where every piece of the robot is now: its part number, whether it shows, and its place, turn and size as numbers. */
const snapshot = pieces => pieces.map(o => ({ n: o.userData.n, visible: o.visible, at: [...o.position.toArray(), ...o.quaternion.toArray(), ...o.scale.toArray()] }));

/** Play a show on for `seconds`, a frame at a time, the way the game does (arms first, then the show). */
function playFor(stage, helpers, seconds) {
  for (let t = 0; t < seconds; t += FRAME) { helpers.update(t, false); stage.update(FRAME); }
}

test('the plan: chassis first, parents before children, about seven seconds, the same every time', () => {
  const { built } = setUp(), plan = planAssembly(built.parts, { slots: 30 });
  const ids = plan.steps.map(s => built.parts.find(p => p.n === s.n).def.id);
  assert.deepEqual(ids, ['chassis-car3', 'brain', 'power-aa', 'servo-disk', 'arm-short', 'claw']);
  const startOf = new Map(plan.steps.map(s => [s.n, s.at]));
  for (const p of built.robot.parts) if (p.on) assert.ok(startOf.get(p.on[0]) < startOf.get(p.n), `part ${p.n} sets off after the part it sits on`);
  assert.ok(plan.end >= 6 && plan.end <= 8, `the whole robot takes ${plan.end} s`);
  plan.steps.forEach((s, i) => {
    assert.ok(s.slot >= 0 && s.slot < 30 && (s.slot < 15) === (i % 2 === 0), 'the racks take turns');
    assert.ok(Math.abs(Math.hypot(...s.spin) - 1) < 1e-9, 'the spin axis has length 1');
  });
  for (let i = 1; i < plan.cues.length; i++) assert.ok(plan.cues[i - 1].at <= plan.cues[i].at, 'the cues are in order');
  assert.ok(plan.cues.every(c => c.at <= plan.end));
  assert.deepEqual(planAssembly(built.parts, { slots: 30 }), plan, 'the same plan again');

  const one = planAssembly(built.parts, { only: [6], slots: 30 });
  assert.deepEqual(one.steps.map(s => s.n), [6]);
  assert.ok(one.end >= 1.4 && one.end <= 2, `one part takes ${one.end} s`);
  // a part that locks before the next one sets off, and bolts that are in before the show ends
  assert.ok(SHOW.fly < SHOW.lock && SHOW.lock < SHOW.gap && SHOW.bolts[1] + SHOW.bolt <= SHOW.scanFrom + SHOW.scan);

  const calm = planAssembly(built.parts, { calm: true, slots: 30 });
  assert.ok(calm.end <= 3 && calm.end === 5 * CALM.gap + CALM.settle, `the calm version takes ${calm.end} s`);
  assert.equal(planAssembly([], { slots: 30 }).end, 0, 'nothing to add: nothing to wait for');
});

test('the show: parts are hidden, fly in one after the other, and every part ends exactly where it was built', () => {
  const { stage, helpers, built, table, pieces } = setUp(), before = snapshot(pieces), done = [];
  const show = stage.assemble(built, { paused: true, onDone: skipped => done.push(skipped) });
  assert.ok(pieces.every(o => !o.visible), 'before it starts no part is there (only their holograms)');
  assert.equal(table.children.length, 2, 'the holograms stand beside the robot');
  playFor(stage, helpers, 1);
  assert.ok(pieces.every(o => !o.visible) && !stage.busy && show.progress === 0, 'a paused show waits');

  show.play();
  playFor(stage, helpers, 2.5);
  const mid = snapshot(pieces);
  mid.forEach((p, i) => {
    if (p.n <= 2) assert.deepEqual(p, before[i], `part ${p.n} is on`);
    else if (p.n === 3) assert.ok(p.visible && Math.hypot(p.at[0] - before[i].at[0], p.at[1] - before[i].at[1], p.at[2] - before[i].at[2]) > 1, 'part 3 is on its way');
    else assert.ok(!p.visible, `part ${p.n} has not set off`);
  });
  assert.ok(stage.busy && show.running && show.progress > 0.3 && show.progress < 0.5);
  for (const name of ['shoulder', 'elbow', 'wrist', 'turret']) {
    for (const n of [0, 1]) assert.ok(Number.isFinite(helpers.arms.getObjectByName(`arm${n}.${name}`).rotation[name === 'turret' ? 'y' : 'x']), `arm ${n}'s ${name}`);
  }
  assert.ok(Math.abs(helpers.arms.getObjectByName('arm0.carriage').position.x + 9) > 1, 'the hand arm has left its resting place');

  playFor(stage, helpers, show.end);
  assert.deepEqual(snapshot(pieces), before, 'every part exactly at its built pose');
  assert.deepEqual(done, [false], 'onDone once, not skipped');
  assert.ok(!show.running && show.progress === 1);
  assert.equal(table.children.length, 1, 'the holograms are gone');
  helpers.update(0, true);
  assert.equal(helpers.arms.getObjectByName('arm0.carriage').position.x, -9, 'the arms are back where they wait');
});

test('a skip ends at the finished robot, and the same show plays the same twice', () => {
  const a = setUp(), b = setUp(), before = snapshot(a.pieces), done = [];
  const show = a.stage.assemble(a.built, { onDone: skipped => done.push(skipped) });
  b.stage.assemble(b.built);
  playFor(a.stage, a.helpers, 3.3);
  playFor(b.stage, b.helpers, 3.3);
  assert.deepEqual(snapshot(a.pieces), snapshot(b.pieces), 'two shows, the same picture after 3.3 s');
  assert.notDeepEqual(snapshot(a.pieces), before);
  show.skip();
  assert.deepEqual(snapshot(a.pieces), before, 'after the skip every part is exactly at its built pose');
  assert.deepEqual(done, [true]);
  show.skip();
  playFor(a.stage, a.helpers, 1);
  assert.deepEqual(done, [true], 'a second skip does nothing');
  assert.ok(!a.stage.busy, 'and the stage comes to rest');
});

test('adding one part leaves the others alone; a new show ends the one before it', () => {
  const { stage, helpers, built, pieces } = setUp(), before = snapshot(pieces), done = [];
  stage.assemble(built, { onDone: () => done.push('all') });
  const show = stage.assemble(built, { parts: [6], onDone: () => done.push('claw') });
  assert.deepEqual(done, ['all'], 'the first show was ended');
  for (let t = 0; t < show.end - 0.1; t += FRAME) {
    stage.update(FRAME);
    snapshot(pieces).forEach((p, i) => { if (p.n !== 6) assert.deepEqual(p, before[i]); });
  }
  assert.ok(show.running);
  playFor(stage, helpers, 0.2);
  assert.deepEqual(snapshot(pieces), before);
  assert.deepEqual(done, ['all', 'claw']);
});

test('the calm version: no flights – a part appears close to its place and settles; the arms stay at rest', () => {
  const { stage, helpers, built, pieces } = setUp(), before = snapshot(pieces);
  const show = stage.assemble(built, { calm: true });
  assert.ok(show.end <= 3);
  for (let t = 0; t < show.end + 0.1; t += FRAME) {
    helpers.update(0, true);
    stage.update(FRAME);
    snapshot(pieces).forEach((p, i) => {
      if (p.visible) assert.ok(Math.hypot(p.at[0] - before[i].at[0], p.at[1] - before[i].at[1], p.at[2] - before[i].at[2]) <= 0.6, `part ${p.n} stays near its place`);
      assert.deepEqual(p.at.slice(3), before[i].at.slice(3), 'no turning, no growing');
    });
    assert.equal(helpers.arms.getObjectByName('arm0.carriage').position.x, -9);
  }
  assert.deepEqual(snapshot(pieces), before);
});

test('the helper arms reach every spot a show sends them to, also on the lowest and widest robots (B-020)', () => {
  const robots = [starterRobot(), ...bases().map(d => newRobot(d.id, { id: 'r', name: 'r' })), BUILDS.plateCar(), BUILDS.bigWheelCar(), BUILDS.scoopCar()];
  for (const data of robots) {
    const helpers = helperArms(-9), stage = createAssembly({ helpers, slots: SLOTS }), guide = helpers.guide, tip = new Vector3();
    let worst = 0;
    // where the tool's tip really is (its joint, then the tip's length below it) against where the show asked for it
    helpers.guide = (n, target, lean, turn, k) => {
      guide(n, target, lean, turn, k);
      if (k < 1) return;
      helpers.arms.getObjectByName(`arm${n}.tool`).updateWorldMatrix(true, false);
      tip.set(0, -2.2, 0).applyMatrix4(helpers.arms.getObjectByName(`arm${n}.tool`).matrixWorld);
      worst = Math.max(worst, tip.distanceTo(new Vector3(...target)));
    };
    const built = buildRobot(data, (code, detail) => assert.fail(`${code} ${detail}`)), table = new Group();
    table.rotation.y = -0.5;
    table.position.y = 0.3;                              // the turntable's top, as in the shop
    built.group.position.y = reachBelow(built);
    table.add(built.group);
    playFor(stage, helpers, stage.assemble(built).end + 0.1);
    assert.ok(worst < 0.01, `${data.parts[0].part} with ${data.parts.length} parts: a tool missed its spot by ${worst.toFixed(2)}`);
  }
});

test('taking parts off plays the show backwards: the last part added leaves first, the rest stay, then they are gone', () => {
  const { stage, helpers, built, pieces } = setUp(), before = snapshot(pieces), done = [];
  const plan = planAssembly(built.parts, { only: [5, 6], slots: 30, reverse: true });
  assert.equal(plan.scanAt, Infinity, 'no scan when parts leave');
  assert.equal(plan.end, planAssembly(built.parts, { only: [5, 6], slots: 30 }).end, 'as long as adding them');
  const flights = plan.cues.filter(c => c.what === 'fly').map(c => plan.steps[c.step].n);
  assert.deepEqual(flights, [6, 5], 'the claw flies off before the arm it sits on');
  assert.ok(plan.cues.every((c, i) => c.at >= 0 && c.at <= plan.end && (!i || plan.cues[i - 1].at <= c.at)), 'the cues are in order, within the show');

  const show = stage.assemble(built, { parts: [5, 6], reverse: true, onDone: skipped => done.push(skipped) });
  assert.deepEqual(snapshot(pieces), before, 'at the start every part is still on');
  let moved = false;
  for (let t = 0; t < show.end - 0.05; t += FRAME) {
    helpers.update(t, false);
    stage.update(FRAME);
    snapshot(pieces).forEach((p, i) => {
      if (p.n < 5) assert.deepEqual(p, before[i], `part ${p.n} stays`);
      else moved ||= p.visible && Math.hypot(p.at[0] - before[i].at[0], p.at[1] - before[i].at[1], p.at[2] - before[i].at[2]) > 1;
    });
  }
  assert.ok(moved, 'the arm and the claw fly away');
  assert.ok(Math.abs(helpers.arms.getObjectByName('arm1.carriage').position.x - 9) < 0.2, 'the arms are back at rest at the end');
  playFor(stage, helpers, 0.1);
  assert.deepEqual(done, [false]);
  snapshot(pieces).forEach((p, i) => assert.ok(p.n < 5 ? p.visible && p.at.every((v, k) => v === before[i].at[k]) : !p.visible, `part ${p.n}`));

  const skipped = setUp(), again = stage.assemble(skipped.built, { parts: [6], reverse: true, calm: true });
  playFor(stage, skipped.helpers, 0.3);
  assert.ok(skipped.pieces.filter(o => o.userData.n === 6).every(o => o.visible), 'calm: the claw is still there, lifting off');
  again.skip();
  assert.ok(skipped.pieces.every(o => o.visible === (o.userData.n !== 6)), 'a skip: the claw is gone at once, the rest stays');
});
