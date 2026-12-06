/* Unit tests for the block runner (src/logic/run.js): the starter robot runs small programs in real headless physics. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { starterRig, turnBetween, apart } from './rig.mjs';
import { LAYOUT } from '../../src/scenes/hall.js';
import { starterRobot } from '../../src/parts/starter.js';

const forward = squares => ({ b: 'forward', squares }), back = squares => ({ b: 'back', squares });
const turn = (dir, amount) => ({ b: 'turn', dir, amount });
const beep = note => ({ b: 'beep', note });

test('forward and back stop after the right number of squares (1 square = 2 units), driving straight', async () => {
  const s = await starterRig(), start = s.pose();
  for (const [block, z] of [[forward(1), 2], [forward(2), 6], [back(3), 0], [back(0.5), -1]]) {
    s.run([block]);
    const p = s.pose();
    console.log(`  ${block.b} ${block.squares}: at z ${(p.z - start.z).toFixed(3)} (want ${z}), x ${(p.x - start.x).toFixed(3)}, heading ${p.heading.toFixed(2)}°`);
    assert.ok(Math.abs(p.z - start.z - z) < 0.2, `${block.b} ${block.squares} ends at z ${z} ± 0.2 (${(p.z - start.z).toFixed(3)})`);
    assert.ok(Math.abs(p.x - start.x) < 0.2 && Math.abs(turnBetween(start.heading, p.heading)) < 3, 'and it kept straight');
  }
  assert.deepEqual(s.reports, []);
  s.w.dispose();
});

test('turns stop at an eighth, a quarter, a half and a full turn (± 5°), left and right, without leaving the spot', async () => {
  const s = await starterRig(), start = s.pose();
  for (const [amount, degrees] of [['quarter', 90], ['eighth', 45], ['half', 180], ['full', 360]]) {
    for (const [dir, sign] of [['left', 1], ['right', -1]]) {
      const before = s.pose();
      s.run([turn(dir, amount)]);
      const p = s.pose(), miss = turnBetween(before.heading + sign * degrees, p.heading);
      console.log(`  turn ${dir} ${amount}: missed by ${miss.toFixed(2)}°`);
      assert.ok(Math.abs(miss) < 5, `turn ${dir} ${amount} ends ${degrees}° round ± 5° (missed by ${miss.toFixed(2)}°)`);
    }
  }
  assert.ok(apart(start, s.pose()) < 0.3, `after all the turns it still stands on its spot (${apart(start, s.pose()).toFixed(3)} away)`);
  s.w.dispose();
});

test('repeat runs its body that many times, also inside another repeat; a square of four sides closes', async () => {
  const s = await starterRig(), start = s.pose();
  s.run([{ b: 'repeat', times: 2, body: [beep('C5'), { b: 'repeat', times: 3, body: [beep('E5')] }] }, beep('G5')]);
  assert.equal(s.beeps.map(b => b.note).join(' '), 'C5 E5 E5 E5 C5 E5 E5 E5 G5');
  s.run([{ b: 'repeat', times: 4, body: [forward(2), turn('left', 'quarter')] }]);
  const p = s.pose();
  console.log(`  the square ends ${apart(start, p).toFixed(3)} units and ${turnBetween(start.heading, p.heading).toFixed(2)}° from its start`);
  assert.ok(apart(start, p) < 0.3 && Math.abs(turnBetween(start.heading, p.heading)) < 5, 'four sides and four quarter turns end where they began');
  assert.deepEqual(s.reports, []);
  s.w.dispose();
});

test('a block the runner cannot use is skipped and logged (RA-L01); the program goes on', async () => {
  const s = await starterRig(), start = s.pose();
  const steps = s.run([
    { b: 'moonwalk' }, forward(-1), forward('2'), back(1000), turn('left', 'third'), turn('up', 'quarter'), { b: 'arm', to: 'sideways' },
    { b: 'claw', open: 'yes' }, { b: 'wait', beats: 0 }, { b: 'lights', color: 'constructor' }, beep('H9'),
    { b: 'repeat', times: 0, body: [beep('C5')] }, { b: 'repeat', times: 2 }, null, 'forward', beep('C6'),
  ]);
  assert.deepEqual(s.reports, ['moonwalk', 'forward', 'forward', 'back', 'turn', 'turn', 'arm', 'claw', 'wait', 'lights', 'beep', 'repeat', 'repeat', 'null', 'forward']
    .map(id => `RA-L01 ${id}`));
  assert.deepEqual(s.beeps.map(b => b.note), ['C6'], 'the good block after them still ran');
  assert.ok(steps < 20 && apart(start, s.pose()) < 0.05, 'and nothing moved (only the good beep took its moment: a quarter of a second)');
  s.w.dispose();
});

test('the same program in the same place ends in exactly the same pose (deterministic)', async () => {
  const program = [forward(1.5), turn('right', 'quarter'), { b: 'arm', to: 'down' }, back(1), turn('left', 'half'), { b: 'claw', open: true }, forward(1)];
  const ends = [];
  for (let i = 0; i < 2; i++) {
    const s = await starterRig();
    const steps = s.run(program);
    ends.push({ steps, ...s.pose() });
    s.w.dispose();
  }
  assert.deepEqual(ends[0], ends[1]);
});

test('it shows which block is running, and stop() ends the program with the robot standing still', async () => {
  const s = await starterRig(), program = [beep('C5'), forward(5), beep('E5')];
  assert.equal(s.runner.running, false);
  s.runner.start(program);
  assert.ok(s.runner.running && s.runner.block === null, 'started, no block yet');
  for (let i = 0; i < 30; i++) s.tick();
  assert.equal(s.runner.block, program[1], 'the forward block is the one running');
  s.runner.stop();
  assert.ok(!s.runner.running && s.runner.block === null, 'stopped');
  s.still(1);
  const a = s.pose();
  s.still(0.5);
  assert.ok(apart(a, s.pose()) < 0.02, 'the robot stands still');
  assert.ok(a.z > 0.5 && a.z < 9, `it stopped on the way (z ${a.z.toFixed(2)})`);
  assert.deepEqual(s.beeps.map(b => b.note), ['C5'], 'the rest of the program did not run');
  s.w.dispose();
});

test('with a beat every block starts on a half beat, and wait counts beats', async () => {
  const s = await starterRig();
  const steps = s.run([beep('C5'), forward(0.5), beep('E5'), turn('left', 'eighth'), beep('G5'), { b: 'wait', beats: 2 }, beep('C6')], 32);
  console.log(`  notes at steps ${s.beeps.map(b => b.tick).join(', ')}; ${steps} steps in all`);
  assert.equal(s.beeps.length, 4);
  for (const b of s.beeps) assert.equal(b.tick % 16, 0, `${b.note} starts on a half beat (step ${b.tick})`);
  assert.equal(s.beeps[3].tick - s.beeps[2].tick, 64, 'wait 2 beats = 64 steps');
  s.w.dispose();
});

test('a block that cannot get there gives up: against a wall, and with no power to the wheels', async () => {
  // the hall: from 2 squares before the far wall, 4 squares forward can't be done
  const edge = Math.max(...LAYOUT.statics.map(b => Math.abs(b.pos[2])));
  const s = await starterRig({ statics: LAYOUT.statics, pos: [0, 0.05, edge - 8], yaw: 0 });
  const steps = s.run([forward(6), beep('C5')]);
  assert.ok(steps < 600 && s.beeps.length === 1, `gave up at the wall after ${steps} steps and went on`);
  assert.ok(!s.pose().wild && s.pose().up > 0.9, 'still on its wheels');
  s.w.dispose();
  const dead = await starterRig({ wheels: false }), start = dead.pose();
  const waited = dead.run([forward(1), turn('left', 'quarter'), beep('C5')]);
  assert.ok(waited < 600 && dead.beeps.length === 1 && apart(start, dead.pose()) < 0.05, `without power it stays put and the program ends (${waited} steps)`);
  dead.w.dispose();
});

test('driving up the hall ramp still ends after the right distance', async () => {
  // the ramp (x 9 to 17) rises from z = 9 to z = −1; start on the floor in front of it, facing it
  const s = await starterRig({ statics: LAYOUT.statics, pos: [13, 0.05, 12], yaw: Math.PI }), start = s.pose();
  s.run([forward(3)]);
  const p = s.pose();
  console.log(`  up the ramp: drove ${(start.z - p.z).toFixed(3)} units, now ${p.y.toFixed(2)} high`);
  assert.ok(Math.abs(start.z - p.z - 6) < 0.2, `3 squares up the ramp = 6 units (${(start.z - p.z).toFixed(3)})`);
  assert.ok(p.y > 0.4 && !p.wild && p.up > 0.9, 'and it stands on the slope');
  s.w.dispose();
});

test('"arm to the floor" brings the claw down to a crate on the floor; with a gripper, a program picks the crate up', async () => {
  const crate = LAYOUT.toys.find(t => t.kind === 'crate'), middle = crate.shape.size[1] / 2, far = [{ kind: 'crate', pos: [40, middle, 40] }];
  // the starter as it comes (a crate far away, so the grab watches its claw): "down" leaves the claw high over a crate,
  // "floor" brings it to where it can hold one (up to grab.round from the crate's middle), the robot still standing
  const heights = {};
  for (const to of ['down', 'floor']) {
    const s = await starterRig({ toys: far });
    s.run([{ b: 'claw', open: true }, { b: 'arm', to }]);
    heights[to] = s.grab.tools[0].at.y;
    assert.ok(s.pose().up > 0.99 && !s.pose().wild, `arm ${to}: the robot stands upright`);
    assert.deepEqual(s.reports, []);
    s.w.dispose();
  }
  console.log(`  the claw's middle: arm down ${heights.down.toFixed(2)} high, arm to the floor ${heights.floor.toFixed(2)} (a crate's middle: ${middle})`);
  assert.ok(heights.down - middle > crate.grab.round, '"down" stays out of a crate\'s reach');
  assert.ok(Math.abs(heights.floor - middle) < crate.grab.round, '"floor" comes down to it');

  // the starter with a gripper turned a quarter (it closes left–right with the arm down): open, arm to the floor, one
  // square forward, close, arm up. The crate stands where his program would need it, give or take: its middle up to
  // 0.6 further than the gripper gets and 0.3 to either side
  const data = starterRobot();
  Object.assign(data.parts[5], { part: 'gripper', turn: 1 });
  const probe = await starterRig({ data, toys: far });
  probe.run([{ b: 'claw', open: true }, { b: 'arm', to: 'floor' }]);
  const at = probe.grab.tools[0].at.clone();
  probe.w.dispose();
  const lifted = { floor: 0, down: 0 }, tries = [];
  for (const to of ['floor', 'down']) {
    for (const [dx, dz] of [[0, 2], [-0.3, 2], [0.3, 2], [0, 2.6], [-0.3, 2.6], [0.3, 2.6]]) {
      const s = await starterRig({ data, toys: [{ kind: 'crate', pos: [at.x + dx, middle, at.z + dz] }] });
      s.run([{ b: 'claw', open: true }, { b: 'arm', to }, { b: 'forward', squares: 1 }, { b: 'claw', open: false }, { b: 'arm', to: 'up' }]);
      const y = s.toys[0].body.translation().y;
      if (y > middle + 2) lifted[to]++;
      tries.push(`${to} ${dx},${dz}: ${y.toFixed(1)}`);
      assert.ok(s.pose().up > 0.98 && !s.pose().wild, 'it stays on its wheels');
      s.w.dispose();
    }
  }
  console.log(`  crate heights after the program: ${tries.join('; ')}`);
  assert.equal(lifted.floor, 6, 'with "floor" every crate is lifted');
  assert.equal(lifted.down, 0, 'with "down" none is (the gripper stops above it)');
});

test('one block at a time (the step button): every block that takes time waits for its own tap – also inside a repeat; a block it skips takes none of its own', async () => {
  const s = await starterRig();
  const program = [beep('C5'), { b: 'moonwalk' }, { b: 'repeat', times: 2, body: [forward(0.5), beep('E5')] }, beep('G5')];
  s.runner.start(program);
  s.runner.pace(true);
  const taps = [];
  for (let n = 0; s.runner.running && n < 5000; n++) {
    if (s.runner.waiting) {
      const heard = s.beeps.length;
      for (let i = 0; i < 30; i++) s.tick();
      assert.equal(s.beeps.length, heard, 'nothing runs until the tap');
      taps.push(s.runner.coming);
      s.runner.more();
    }
    s.tick();
  }
  assert.deepEqual(s.beeps.map(b => b.note), ['C5', 'E5', 'E5', 'G5']);
  assert.deepEqual(taps, [0, 1, [2, 1], [2, 0], [2, 1], 3], 'six taps for the six blocks that take time; the next one shown by its place (inside the repeat: [the repeat\'s, its place inside])');
  assert.deepEqual(s.reports, ['RA-L01 moonwalk'], 'the block it can\'t run is skipped on the way');
  assert.ok(!s.runner.waiting && s.runner.coming === -1, 'over: nothing waits');
  s.w.dispose();
});
