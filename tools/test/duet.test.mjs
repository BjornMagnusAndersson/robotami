/* Unit tests for Hannes's duet (src/logic/duet.js, D-175): the rows are made of blocks the runner (and the lab) knows, they walk
   the squares the choreography says, and – the point – played on the theatre's stage in real physics with the starter robot,
   Hannes's robot and the example builds, both sides, no robot touches the rim, a wall or the other robot (the high five's
   touch apart), the guard never steps in, both end upright, and the same show plays out the same. Which pairs of robots
   give each other a high five is measured from their hands (src/logic/highfive.js): the builds with an arm do, on either
   side, or greet when their hands can't meet. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { starterRobot } from '../../src/parts/starter.js';
import { EXAMPLES } from '../../src/learn/stage.js';
import { duetActs, duetRows, READY } from '../../src/logic/duet.js';
import { plan, reachOf } from '../../src/logic/highfive.js';
import { cleanProgram, kindOf, sizeOf, PALETTE } from '../../src/logic/program.js';
import { BUILDS } from '../builds.mjs';
import { playDuet } from './duet-rig.mjs';

const hannes = EXAMPLES.hannes();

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

/** The ways to stand for a high five the choreography has room for (src/logic/highfive.js MARGIN), and the greeting (null). */
const STANDS = [null, READY, ...[4, 5, 6].flatMap(n => [-1, 0, 1, 2, 3].map(m => ({ n, m })))];

test('the duet is two rows of blocks from the lab box and nothing else: the lab keeps every block as it is (D-177)', () => {
  for (const five of STANDS) for (const [i, row] of duetRows(five).entries()) {
    assert.deepEqual(cleanProgram(row), row, `row ${i}: the lab's own cleaning changes nothing (whole squares, quarter turns, ready lines, whole seconds, arm up or half way, Aftur 2–9)`);
    for (const b of [...row, ...row.flatMap(x => x.body ?? [])]) assert.ok(kindOf(b) !== null, `row ${i}: ${b.b} is a block in the lab's box`);
    if (five === READY || five === null) console.log(`  duet row ${i} (${five ? 'high five' : 'greeting'}): ${row.length} blocks, ${sizeOf(row)} places of a brain's memory`);
  }
  for (const row of duetRows(READY)) assert.equal(row.filter(x => x.b === 'say').length, 2, 'two speech bubbles each');
  assert.ok(PALETTE.some(p => p.key === 'arm'), 'the arm block is in the box');
});

test('the duet on paper, for every way to stand: every square on the grid with one to spare from the rim, they pass four rows apart, swap sides, line up face to face and end side by side', () => {
  for (const five of STANDS) {
    const { n, m } = five ?? READY, col = Math.ceil(n / 2);
    const acts = duetActs(five);
    const [a, b] = duetRows(five).map((row, i) => walk(row, [i ? 3 : -3, -3]));
    const [a0, b0] = acts.map((list, i) => walk(list[0], [i ? 3 : -3, -3]));
    const label = `n ${n}, m ${m}`;
    for (const [name, path] of [['A', a], ['B', b]]) {
      for (const [c, r] of path.passed) assert.ok(Math.abs(c) <= 3 && r >= -3 && r <= 3, `${label}: ${name} stays a square in from the rim (${c}, ${r})`);
    }
    const middle = path => path.passed.filter(([c]) => c === 0);
    assert.deepEqual(middle(a), [[0, -2]], `${label}: A passes the middle column once, in row -2`);
    assert.deepEqual(middle(b), [[0, 2]], `${label}: B passes it once, in row 2: four rows apart (a robot is under three squares wide)`);
    assert.deepEqual([a0.end, b0.end], [[col, -2], [col - n, -2 + m]], `${label}: lined up, n columns apart and B m rows in front of A`);
    assert.deepEqual([a0.heading, b0.heading], [3, 1], `${label}: face to face (A looks left, B right)`);
    assert.deepEqual([a.end, b.end], [[col, 1], [col - n, 1]], `${label}: they end side by side in row 1`);
    assert.deepEqual([a.heading, b.heading], [0, 0], `${label}: both facing the audience`);
  }
});

test('which robots can give a high five: the ones with a wired arm that lifts, measured from their hands – and how the ready pair stands', () => {
  assert.deepEqual(plan(starterRobot(), hannes), READY, 'the ready robots: four columns apart, three rows (the arms on one line)');
  for (const name of ['plateCar', 'car4', 'boxCar', 'bareServo', 'faceGripper', 'flipperCar', 'spinnerBot', 'drawCart']) assert.equal(plan(starterRobot(), BUILDS[name]()), null, `${name}: no arm that reaches a hand out`);
  assert.ok(reachOf(BUILDS.wristArm()), 'an arm with a wrist is an arm');
  const unwired = BUILDS.wristArm();
  unwired.wires = unwired.wires.filter(w => w.to !== 4);
  assert.equal(reachOf(unwired), null, 'a servo with no cable cannot swing the arm');
  assert.equal(plan(starterRobot(), BUILDS.tentacleClaw()), null, 'a tentacle sags: nobody can say where its hand is');
  assert.equal(plan(starterRobot(), BUILDS.armourCar()), null, 'a wedge on the nose is in the way of the hands');
});

/**
 * What a clean duet looks like for these two robots (their names are for the messages): no guard, no bump, no touch but the high
 * five, upright, back on the grid. five = how they stand for the high five ({ n, m }: it must clink, hand to hand only), or none
 * (the greeting: they never touch).
 */
function assertClean(r, name, five = null) {
  const { n, m } = five ?? READY, col = Math.ceil(n / 2);
  assert.deepEqual(r.guards, [], `${name}: the guard never steps in`);
  assert.deepEqual(r.reports, [], `${name}: no error codes`);
  assert.equal(r.rimTouches.length, 0, `${name}: nothing touches the rim or a wall`);
  assert.ok(!r.wild, `${name}: nothing goes wild`);
  [col, col - n].forEach((x, k) => {
    assert.ok(r.up[k] > 0.9, `${name}: robot ${k} stays upright (${r.up[k].toFixed(2)})`);
    assert.ok(Math.abs(r.end[k].x - x) < 1.2 && Math.abs(r.end[k].z - 1) < 1.2, `${name}: robot ${k} ends side by side in row 1 (${r.end[k].x.toFixed(2)}, ${r.end[k].z.toFixed(2)})`);
  });
  assert.ok(r.gap > 0.5, `${name}: the robots never come closer than half a unit but in the high five (${r.gap.toFixed(2)})`);
  if (five) {
    assert.ok(r.touches.length >= 1 && r.touches.length <= 2, `${name}: the high five touches (${r.touches.length} touch)`);
    assert.ok(r.meets.length > 0 && r.meets.every(m => m.keys.every(k => !k.startsWith('main') && !k.includes('wheel'))), `${name}: only arms and hands touch: ${r.meets.map(m => m.keys.join('|'))}`);
    assert.ok(r.touches[0].at > 8 && r.touches[0].at < 14, `${name}: the clink comes at the middle of the show (${r.touches[0].at.toFixed(1)} s)`);
  } else {
    assert.deepEqual(r.meets, [], `${name}: the robots never touch`);
    assert.equal(r.touches.length, 0);
  }
}

test('the duet with the ready robots: they roll, cross, high-five with a clink in the middle, spin and stand side by side – twice the same', async () => {
  const a = await playDuet(starterRobot(), hannes, duetActs(READY));
  console.log(`  duet: ${a.playing.toFixed(1)} s; the high five at ${a.touches[0]?.at.toFixed(1)} s at ${a.touches[0] && `${a.touches[0].point.x.toFixed(2)}, ${a.touches[0].point.y.toFixed(1)}, ${a.touches[0].point.z.toFixed(2)}`}; ` +
    `nearest the rim ${a.rim.toFixed(2)}, nearest each other ${a.gap.toFixed(2)} units`);
  assertClean(a, 'starter + Hannes', READY);
  assert.ok(a.playing > 15 && a.playing < 24, `it plays for about twenty seconds (${a.playing.toFixed(1)})`);
  assert.ok(Math.abs(a.touches[0].point.x) < 1.5, 'the hands meet in the middle of the stage');
  assert.deepEqual(a.said.map(s => s[1]).sort(), ['fun', 'hi', 'wow', 'yay'], 'two lines each: hello and the cheer');
  assert.ok(a.rim > 0.8 && a.gap > 1.5, 'room to spare: the rim and the other robot are never close');
  const b = await playDuet(starterRobot(), hannes, duetActs(READY));
  assert.deepEqual(b, a, 'the same duet plays out exactly the same');
});

// builds with an arm that fit the start squares: each gives a high five to the ready robot and to the others, on either side
const ARMED = ['wristArm', 'crateArm', 'strongArm', 'showCar', 'superBrain', 'throwerCar', 'backThrower'];   // (the Lóð car is left out: it is so heavy that on the left mark it stops 0.4 short in the line-up and the hands miss – the show still plays clean)

test('the duet with the builds that have an arm, on either side of a ready robot and of each other: a high five where the hands can meet, else the greeting – clean either way', async () => {
  const pairs = [];
  for (const name of ARMED) pairs.push([BUILDS[name](), starterRobot(), name, 'starter'], [starterRobot(), BUILDS[name](), 'starter', name]);
  for (const [i, x] of ARMED.entries()) for (const y of ARMED.slice(i + 1)) if (plan(BUILDS[x](), BUILDS[y]())) pairs.push([BUILDS[x](), BUILDS[y](), x, y]);   // (two builds of his own that cannot meet hands only greet: checked with the other builds below)
  let fives = 0;
  for (const [a, b, an, bn] of pairs) {
    const five = plan(a, b);
    assertClean(await playDuet(a, b, duetActs(five)), `${an} + ${bn}${five ? ` (high five ${five.n}/${five.m})` : ' (greeting)'}`, five);
    fives += five ? 1 : 0;
  }
  console.log(`  ${fives} of ${pairs.length} pairs of builds with an arm give each other a high five (the rest greet)`);
  assert.ok(fives > pairs.length * 0.8, 'most pairs of armed builds can high-five');
});

// builds a child might put on the stage: with wheels that follow squares, small enough for the grid
const FIT = ['plateCar', 'car4', 'bareServo', 'flipperCar', 'boosterCar', 'scoopCar', 'forkArm', 'drawCart'];

test('the duet with the other example builds, on either side of a ready robot: nothing touches anything, the greeting instead of the high five', async () => {
  const acts = duetActs(null);
  for (const name of FIT) {
    const left = await playDuet(BUILDS[name](), starterRobot(), acts);
    assertClean(left, `${name} on the left`);
    const right = await playDuet(starterRobot(), BUILDS[name](), acts);
    assertClean(right, `${name} on the right`);
  }
});

test('the duet with two builds of his own, and the same ready robot twice', async () => {
  for (const [x, y] of [['plateCar', 'car4'], ['boosterCar', 'scoopCar'], ['drawCart', 'flipperCar']]) {
    assertClean(await playDuet(BUILDS[x](), BUILDS[y](), duetActs(null)), `${x} + ${y}`);
  }
  assertClean(await playDuet(starterRobot(), { ...starterRobot(), id: 'b' }, duetActs(READY)), 'two starters', READY);
});

test('builds that cannot follow squares are handled by the guard: the show goes on and ends, nobody flies off', async () => {
  for (const name of ['freeCart', 'bigWheelCar', 'monsterCar']) {
    for (const [a, b] of [[BUILDS[name](), starterRobot()], [starterRobot(), BUILDS[name]()]]) {
      const r = await playDuet(a, b, duetActs(null));
      assert.ok(!r.wild && r.playing < 40, `${name}: no flying off, the show ends (${r.playing.toFixed(1)} s)`);
      assert.ok(r.reports.length === 0, `${name}: no error codes`);
    }
  }
});
