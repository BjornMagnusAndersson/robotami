/* Unit tests for the garage's robot lists (src/workshop/garage.js): new robots, copies, the recycle bin, the 12-robot
   limit (B-013 and B-003), names, the shelf order, a robot from a gift – and the save keeping both lists safe
   (src/core/save.js). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import {
  MAX_ROBOTS, NAME_LENGTH, freshId, canBuild, bases, partCount, cleanName, freeName, newRobot, copyRobot, owned, toFront,
  addRobot, throwAway, restore, shelfOrder, padReady, machineName, receive,
} from '../../src/workshop/garage.js';
import { READY } from '../../src/parts/ready.js';
import { BIN_SIZE, freshState, upgrade } from '../../src/core/save.js';
import { starterRobot } from '../../src/parts/starter.js';
import { buildRobot } from '../../src/parts/build.js';
import { T } from '../../src/text/is.js';

/** A garage of n robots (copies of the starter robot with ids r01, r02 …). */
const garage = n => Array.from({ length: n }, (_, i) => ({ ...starterRobot(), id: `r${String(i + 1).padStart(2, '0')}`, name: `B${i + 1}` }));

test('ids are new every time and sort in the order they were made', () => {
  const ids = Array.from({ length: 50 }, freshId);
  assert.equal(new Set(ids).size, 50);
  assert.deepEqual([...ids].sort(), ids);
});

test('a new robot on every base has a brain on top and a battery box, and builds (it drives: ready.test.mjs)', () => {
  assert.ok(bases().length >= 4, 'every chassis is a base');
  for (const def of bases()) {
    const robot = newRobot(def.id, { id: 'rx', name: 'Nýr' });
    assert.equal(robot.parts[0].part, def.id);
    assert.equal(robot.parts[1]?.part, 'brain', `${def.id} gets a brain`);
    assert.ok(['top', 'top-front'].includes(robot.parts[1].on[1]), 'on its top');
    assert.equal(robot.parts[2]?.part, 'power-aa', `${def.id} gets a battery box`);
    assert.equal(robot.lastN, robot.parts.length);
    const built = buildRobot(robot, () => assert.fail('nothing unknown'));
    assert.equal(built.parts.length, robot.parts.length);
  }
});

test('names are tidied and new names are free', () => {
  assert.equal(cleanName('  Bolta   Bjartur  '), 'Bolta Bjartur');
  assert.equal([...cleanName('Þ'.repeat(40))].length, NAME_LENGTH);
  assert.equal(cleanName('😀'.repeat(30)), '😀'.repeat(NAME_LENGTH), 'emoji are not cut in half');
  const robots = [{ name: 'Vélmenni' }, { name: 'Vélmenni 2' }];
  assert.equal(freeName('Vélmenni', robots), 'Vélmenni 3');
  assert.equal(freeName('Vélmenni 2', robots), 'Vélmenni 3', 'a copy of "Vélmenni 2" is not "Vélmenni 2 2"');
  assert.equal(freeName('Kalli', robots), 'Kalli');
  assert.ok(freeName('Þ'.repeat(20), [{ name: 'Þ'.repeat(20) }]).length <= NAME_LENGTH);
  assert.equal(machineName('Bolta', 'Bjartur'), 'Bolta-Bjartur');
  for (const a of T.nameFirst) for (const b of T.nameSecond) assert.ok(machineName(a, b).length <= NAME_LENGTH, `${a}-${b} fits`);
  assert.ok(T.nameFirst.length >= 20 && T.nameSecond.length >= 20);
});

test('a copy is the same robot with a new id and its own name', () => {
  const robots = garage(2), copy = copyRobot(robots[0], robots, 'rnew', 'Vélmenni');
  assert.equal(copy.id, 'rnew');
  assert.equal(copy.name, 'B1 2');
  assert.deepEqual(copy.parts, robots[0].parts);
  copy.parts[0].paint.main = 'ruby';
  assert.notEqual(robots[0].parts[0].paint.main, 'ruby', 'the copy shares nothing with the original');
  assert.equal(copyRobot({ ...robots[0], name: '' }, [], 'r', 'Vélmenni').name, 'Vélmenni');
});

test('the ready robot becomes his own the first time the garage changes', () => {
  const ready = starterRobot();
  assert.deepEqual(owned([], ready, 'rme'), [{ ...ready, id: 'rme' }]);
  const robots = garage(2);
  assert.equal(owned(robots, ready, 'rme'), robots);
});

test('robots are added first (onto the pad), never past the limit', () => {
  let robots = [];
  for (let i = 0; i < MAX_ROBOTS; i++) robots = addRobot(robots, { id: `n${i}`, parts: [] }).robots;
  assert.equal(robots.length, MAX_ROBOTS);
  assert.equal(robots[0].id, `n${MAX_ROBOTS - 1}`);
  assert.deepEqual(addRobot(robots, { id: 'too many' }), { why: 'full' });
  assert.deepEqual(toFront(garage(3), 2).map(r => r.id), ['r03', 'r01', 'r02']);
});

test('the recycle bin keeps the last five; the last robot stays; robots come back from the bin', () => {
  let robots = garage(8), recycled = [];
  for (let i = 0; i < 7; i++) ({ robots, recycled } = throwAway(robots, recycled, 0));
  assert.deepEqual(robots.map(r => r.id), ['r08']);
  assert.equal(recycled.length, BIN_SIZE);
  assert.deepEqual(recycled.map(r => r.id), ['r07', 'r06', 'r05', 'r04', 'r03'], 'newest first');
  assert.deepEqual(throwAway(robots, recycled, 0), { why: 'last' }, 'his only robot can\'t be thrown away');
  ({ robots, recycled } = restore(robots, recycled, 2));
  assert.deepEqual(robots.map(r => r.id), ['r05', 'r08'], 'it comes back onto the pad');
  assert.deepEqual(recycled.map(r => r.id), ['r07', 'r06', 'r04', 'r03']);
  assert.deepEqual(restore(garage(MAX_ROBOTS), recycled, 0), { why: 'full' });
  assert.deepEqual(throwAway(garage(3), [], 1).robots.map(r => r.id), ['r01', 'r03']);
});

test('a robot from a gift joins the shelf after the others (the pad keeps its robot); with the garage full it waits in the bin', () => {
  const gift = { ...READY.octopus(), id: 'rg', name: 'Kolkrabbinn' };
  const some = receive(garage(3), [], gift);
  assert.equal(some.where, 'garage');
  assert.deepEqual(some.robots.map(r => r.id), ['r01', 'r02', 'r03', 'rg'], 'last on the shelf: the robot on the pad stays');
  assert.ok(canBuild(some.robots[3]));
  const full = receive(garage(MAX_ROBOTS), garage(BIN_SIZE), gift);
  assert.equal(full.where, 'bin');
  assert.equal(full.robots.length, MAX_ROBOTS, 'the garage is never made longer than the limit');
  assert.equal(full.recycled[0].id, 'rg', 'it waits first in the bin …');
  assert.equal(full.recycled.length, BIN_SIZE, '… which keeps its last five');
  const room = throwAway(full.robots, full.recycled, 5), back = restore(room.robots, room.recycled, room.recycled.findIndex(r => r.id === 'rg'));
  assert.equal(back.robots?.[0].id, 'rg', 'with room again it comes back from the bin onto the pad');
});

test('the shelf keeps its order whichever robot is on the pad', () => {
  const robots = garage(4);
  const order = list => shelfOrder(list).map(i => list[i].id);
  assert.deepEqual(order(robots), ['r01', 'r02', 'r03', 'r04']);
  assert.deepEqual(order(toFront(robots, 2)), ['r01', 'r02', 'r03', 'r04']);
});

test('a robot whose base this game doesn\'t know never leaves the pad empty (B-013)', () => {
  const strange = { id: 'rz', v: 1, name: 'Z', parts: [{ n: 1, part: 'hover-saucer' }, { n: 2, part: 'brain', on: [1, 'top'] }] };
  assert.equal(canBuild(strange), false);
  assert.equal(partCount(strange), 2);
  const mine = garage(2);
  assert.deepEqual(padReady([strange, ...mine], starterRobot(), 'rs').map(r => r.id), ['r01', 'rz', 'r02'], 'one he can build goes first');
  assert.deepEqual(padReady([strange], starterRobot(), 'rs').map(r => r.id), ['rs', 'rz'], 'or the ready robot joins');
  const full = Array.from({ length: MAX_ROBOTS }, (_, i) => ({ ...strange, id: `z${i}` }));
  assert.equal(padReady(full, starterRobot(), 'rs'), full, 'a full garage is never made longer');
  assert.equal(padReady(mine, starterRobot(), 'rs'), mine);
  assert.deepEqual(padReady([], starterRobot(), 'rs'), []);
});

test('the save keeps the bin and never drops a robot (B-003)', () => {
  assert.deepEqual(freshState().recycled, []);
  assert.deepEqual(upgrade({}).recycled, [], 'an old save without a bin gets an empty one');
  const many = garage(15);
  const s = upgrade({ robots: many, recycled: [...garage(7), null, 'x', { id: 3 }] });
  assert.equal(s.robots.length, 15, 'more robots than the limit stay (the limit is kept where robots are added)');
  assert.deepEqual(s.recycled.map(r => r.id), ['r01', 'r02', 'r03', 'r04', 'r05']);
  assert.deepEqual(upgrade({ recycled: 'nonsense' }).recycled, []);
});
