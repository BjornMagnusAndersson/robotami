/* Unit tests for Hannes's duet (src/logic/duet.js, D-175): the rows are made of blocks the runner (and the lab) knows, they walk
   the squares the choreography says, and – the point – played on the theatre's stage in real physics with the starter robot,
   Hannes's robot and the example builds, both sides, no robot touches the rim, a wall or the other robot (the high five's
   touch apart), the guard never steps in, both end upright, and the same show plays out the same. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { starterRobot } from '../../src/parts/starter.js';
import { EXAMPLES } from '../../src/learn/stage.js';
import { duetRows, hasReadyArm } from '../../src/logic/duet.js';
import { MOST_SQUARES, SAY } from '../../src/logic/program.js';
import { NOTES } from '../../src/core/sound.js';
import { GEMS } from '../../src/gfx/paint.js';
import { BUILDS } from '../builds.mjs';
import { playDuet } from './duet-rig.mjs';

const hannes = EXAMPLES.hannes();
const ARMS = ['up', 'middle'];

/** Walk a row on paper: the squares it passes ([column, row] from the grid's middle, rows grow towards the audience) and where it ends, from `from` facing the audience. */
function walk(blocks, from) {
  const way = [[0, 1], [1, 0], [0, -1], [-1, 0]];             // the audience's way, then to the right, to the back, to the left: a left turn goes one on
  let [c, r, h] = [...from, 0];
  const passed = [[c, r]];
  for (const b of blocks) {
    if (b.b === 'turn') h = (h + (b.dir === 'left' ? 1 : 3)) % 4;
    else if (b.b === 'forward') for (let k = 0; k < b.squares; k++) { c += way[h][0]; r += way[h][1]; passed.push([c, r]); }
  }
  return { passed, end: [c, r], heading: h };
}

test('the duet is two rows of blocks the runner knows, in the lab ranges (lights and notes are the runner blocks: the lab has none yet)', () => {
  for (const high of [true, false]) for (const [i, row] of duetRows(high).entries()) {
    for (const b of row) {
      if (b.b === 'forward') assert.ok(Number.isInteger(b.squares) && b.squares >= 1 && b.squares <= MOST_SQUARES, `row ${i}: forward ${b.squares} is whole squares, 1–${MOST_SQUARES}`);
      else if (b.b === 'turn') assert.equal(b.amount, 'quarter', `row ${i}: only quarter turns`);
      else if (b.b === 'wait') assert.ok(Number.isInteger(b.beats / 2) && b.beats <= 10, `row ${i}: whole seconds of waiting`);
      else if (b.b === 'arm') assert.ok(ARMS.includes(b.to), `row ${i}: the arm goes up or half way`);
      else if (b.b === 'say') assert.ok(SAY.includes(b.line), `row ${i}: ${b.line} is one of the ready lines`);
      else if (b.b === 'lights') assert.ok(Object.hasOwn(GEMS, b.color), `row ${i}: ${b.color} is a gem colour`);
      else if (b.b === 'beep') assert.ok(Object.hasOwn(NOTES, b.note), `row ${i}: ${b.note} is a note`);
      else assert.fail(`row ${i}: ${b.b} is not a block the duet may use`);
    }
  }
  for (const row of duetRows(true)) assert.equal(row.filter(x => x.b === 'say').length, 1, 'a speech bubble each');
});

test('the duet on paper: every square on the grid with one to spare from the rim, they pass four rows apart, swap sides and end side by side', () => {
  const [a, b] = duetRows(true).map((row, i) => walk(row, [i ? 3 : -3, -3]));
  for (const [name, path] of [['A', a], ['B', b]]) {
    for (const [c, r] of path.passed) assert.ok(Math.abs(c) <= 3 && r >= -3 && r <= 3, `${name} stays a square in from the rim (${c}, ${r})`);
  }
  const middle = path => path.passed.filter(([c]) => c === 0);
  assert.deepEqual(middle(a), [[0, -2]], 'A passes the middle column once, in row -2');
  assert.deepEqual(middle(b), [[0, 2]], 'B passes it once, in row 2: four rows apart (a robot is under three squares wide)');
  assert.deepEqual([a.end, b.end], [[2, 1], [-2, 1]], 'A ends on the right, B on the left, in row 1');
  assert.deepEqual([a.heading, b.heading], [0, 0], 'both facing the audience');
});

test('the ready robots have the arm that meets; other builds do not', () => {
  assert.ok(hasReadyArm(starterRobot()) && hasReadyArm(hannes));
  for (const name of ['plateCar', 'car4', 'boxCar', 'crane', 'bareServo', 'wristArm']) assert.ok(!hasReadyArm(BUILDS[name]()), `${name} is not the ready robot`);
});

/** What a clean duet looks like for these two robots (their names are for the messages): no guard, no bump, no touch but the high five, upright, back on the grid. */
function assertClean(r, name, { five = false } = {}) {
  assert.deepEqual(r.guards, [], `${name}: the guard never steps in`);
  assert.deepEqual(r.reports, [], `${name}: no error codes`);
  assert.equal(r.rimTouches.length, 0, `${name}: nothing touches the rim or a wall`);
  assert.ok(!r.wild, `${name}: nothing goes wild`);
  for (const k of [0, 1]) {
    assert.ok(r.up[k] > 0.9, `${name}: robot ${k} stays upright (${r.up[k].toFixed(2)})`);
    assert.ok(Math.abs(Math.abs(r.end[k].x) - 2) < 1 && Math.abs(r.end[k].z - 1) < 1, `${name}: robot ${k} ends side by side in row 1 (${r.end[k].x.toFixed(2)}, ${r.end[k].z.toFixed(2)})`);
  }
  assert.ok(r.gap > 0.5, `${name}: the robots never come closer than half a unit but in the high five (${r.gap.toFixed(2)})`);
  if (five) {
    assert.ok(r.touches.length >= 1 && r.touches.length <= 2, `${name}: the high five touches (${r.touches.length} touch)`);
    assert.ok(r.meets.length > 0 && r.meets.every(m => m.keys.every(k => !k.startsWith('main') && !k.includes('wheel'))), `${name}: only arms and hands touch: ${r.meets.map(m => m.keys.join('|'))}`);
  } else {
    assert.deepEqual(r.meets, [], `${name}: the robots never touch`);
    assert.equal(r.touches.length, 0);
  }
}

test('the duet with the ready robots: they roll, cross, high-five with a clink in the middle, spin and stand side by side – twice the same', async () => {
  const a = await playDuet(starterRobot(), hannes, duetRows(true));
  console.log(`  duet: ${a.playing.toFixed(1)} s; the high five at ${a.touches[0]?.at.toFixed(1)} s at ${a.touches[0] && `${a.touches[0].point.x.toFixed(2)}, ${a.touches[0].point.y.toFixed(1)}, ${a.touches[0].point.z.toFixed(2)}`}; ` +
    `nearest the rim ${a.rim.toFixed(2)}, nearest each other ${a.gap.toFixed(2)} units`);
  assertClean(a, 'starter + Hannes', { five: true });
  assert.ok(a.playing > 15 && a.playing < 24, `it plays for about twenty seconds (${a.playing.toFixed(1)})`);
  assert.ok(Math.abs(a.touches[0].point.x) < 1.5, 'the hands meet in the middle of the stage');
  assert.ok(a.touches[0].at > 9 && a.touches[0].at < 13, 'about half way through');
  assert.deepEqual(a.said.map(s => s[1]).sort(), ['hi', 'yay'], 'a line each');
  assert.ok(a.rim > 0.8 && a.gap > 1.5, 'room to spare: the rim and the other robot are never close');
  const b = await playDuet(starterRobot(), hannes, duetRows(true));
  assert.deepEqual(b, a, 'the same duet plays out exactly the same');
});

// builds a child might put on the stage: with wheels that follow squares, small enough for the grid
const FIT = ['plateCar', 'car4', 'bareServo', 'wristArm', 'crateArm', 'flipperCar', 'boosterCar', 'strongArm', 'showCar', 'superBrain', 'throwerCar', 'backThrower', 'scoopCar', 'forkArm', 'drawCart', 'tentacleClaw'];

test('the duet with the example builds, on either side of a ready robot: nothing touches anything, the greeting instead of the high five', async () => {
  const rows = duetRows(false);
  for (const name of FIT) {
    const left = await playDuet(BUILDS[name](), starterRobot(), rows);
    assertClean(left, `${name} on the left`);
    const right = await playDuet(starterRobot(), BUILDS[name](), rows);
    assertClean(right, `${name} on the right`);
  }
});

test('the duet with two builds of his own, and the same ready robot twice', async () => {
  for (const [x, y] of [['plateCar', 'car4'], ['boosterCar', 'strongArm'], ['drawCart', 'scoopCar']]) {
    assertClean(await playDuet(BUILDS[x](), BUILDS[y](), duetRows(false)), `${x} + ${y}`);
  }
  assertClean(await playDuet(starterRobot(), { ...starterRobot(), id: 'b' }, duetRows(true)), 'two starters', { five: true });
});

test('builds that cannot follow squares are handled by the guard: the show goes on and ends, nobody flies off', async () => {
  for (const name of ['freeCart', 'bigWheelCar', 'monsterCar']) {
    for (const [a, b] of [[BUILDS[name](), starterRobot()], [starterRobot(), BUILDS[name]()]]) {
      const r = await playDuet(a, b, duetRows(false));
      assert.ok(!r.wild && r.playing < 40, `${name}: no flying off, the show ends (${r.playing.toFixed(1)} s)`);
      assert.ok(r.reports.length === 0, `${name}: no error codes`);
    }
  }
});
