/* Unit tests for changing a robot in the workshop (src/workshop/edit.js): adding, removing, turning and mirroring
   parts, wires, the limits, and undo. Uses the real part catalogue and the starter robot. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three/webgpu';
import '../../src/parts/index.js';
import { cleanRobot, placeParts, MAX_PARTS } from '../../src/parts/robot.js';
import { starterRobot } from '../../src/parts/starter.js';
import { BUILDS } from '../builds.mjs';
import {
  nextN, branchOf, freeSockets, whyNot, addPart, removePart, turnPart, mirrorSpot, mirrorPart, addWire, removeWire,
  createHistory, otherSide, BRAIN_PORTS,
} from '../../src/workshop/edit.js';
import { portsOf } from '../../src/parts/drive.js';

/** Where each part of a robot sits (robot space, at rest), by number. */
function spots(robot) {
  const { parts } = placeParts(cleanRobot(robot, () => {}));
  return new Map(parts.map(p => [p.n, new Vector3().setFromMatrixPosition(p.matrix)]));
}

test('the other side of a socket', () => {
  assert.equal(otherSide('left'), 'right');
  assert.equal(otherSide('top-back-right'), 'top-back-left');
  assert.equal(otherSide('top'), 'top');
});

test('free sockets: every socket of a known part that nothing sits on', () => {
  const free = freeSockets(starterRobot()).map(f => `${f.n}:${f.socket}`);
  assert.ok(free.includes('1:left') && free.includes('2:right') && free.includes('2:top') && free.includes('5:end') === false);
  assert.ok(!free.includes('1:top') && !free.includes('1:back') && !free.includes('2:left') && !free.includes('4:horn'), 'taken sockets are not free');
  assert.ok(free.includes('4:disk'), "the servo's second socket is free");
});

test('adding a part: a new number, its own colours, the robot passed in untouched', () => {
  const r = starterRobot(), before = JSON.stringify(r);
  const { robot, n } = addPart(r, { part: 'arm-short', on: [1, 'left'], turn: 2 });
  assert.equal(JSON.stringify(r), before);
  assert.equal(n, 7);
  assert.deepEqual(robot.parts.at(-1), { n: 7, part: 'arm-short', on: [1, 'left'], turn: 2, paint: robot.parts.at(-1).paint });
  assert.equal(robot.lastN, 7);
  assert.equal(cleanRobot(robot, () => {}).parts.length, 7, 'it builds');
  assert.equal(addPart(robot, { part: 'claw', on: [1, 'left'] }).why, 'socket', 'a taken socket');
  assert.equal(addPart(robot, { part: 'claw', on: [1, 'nowhere'] }).why, 'socket');
  assert.equal(addPart(robot, { part: 'no-such-part', on: [1, 'right'] }).why, 'socket');
});

test('a number is never given twice, even after parts come off', () => {
  let r = addPart(starterRobot(), { part: 'arm-short', on: [1, 'left'] }).robot;   // n 7
  r = removePart(r, 7).robot;
  assert.equal(nextN(r), 8);
  assert.equal(addPart(r, { part: 'claw', on: [1, 'left'] }).n, 8);
});

test('taking a part off takes everything on it and its wires; the base stays', () => {
  const r = starterRobot();
  assert.deepEqual([...branchOf(r, 4)].sort(), [4, 5, 6]);
  const { robot, gone } = removePart(r, 4);
  assert.deepEqual(gone.sort(), [4, 5, 6]);
  assert.deepEqual(robot.parts.map(p => p.n), [1, 2, 3]);
  assert.deepEqual(robot.wires, [{ from: 3, to: 1 }]);
  assert.equal(removePart(r, 1).robot, r, 'the base never comes off');
  assert.equal(removePart(r, 99).robot, r);
});

test('turning a part goes round in quarter turns; the base does not turn', () => {
  let r = starterRobot();
  for (const want of [0, 1, 2, 3]) { r = turnPart(r, 4); assert.equal(r.parts[3].turn, want); }
  assert.equal(turnPart(r, 1).parts[0].turn, undefined);
});

test('mirroring the arm: a mirror image on the other side, wired like the original', () => {
  const r = starterRobot();
  assert.deepEqual(mirrorSpot(r, 4), [2, 'right']);
  assert.equal(mirrorSpot(r, 5), null, 'the arm sits on the horn: no other side');
  assert.equal(mirrorSpot(r, 3), null, 'the battery sits on the back');
  const { robot, ns } = mirrorPart(r, 4);
  assert.deepEqual(ns, [7, 8, 9]);
  assert.deepEqual(robot.parts.slice(6).map(p => [p.part, p.on, p.turn]), [['servo-disk', [2, 'right'], 1], ['arm-short', [7, 'horn'], 0], ['claw', [8, 'end'], 3]]);
  assert.deepEqual(robot.wires.slice(3), [{ from: 3, to: 7 }, { from: 3, to: 9 }]);
  const at = spots(robot);
  for (const [a, b] of [[4, 7], [5, 8], [6, 9]]) {
    const p = at.get(a), q = at.get(b);
    assert.ok(Math.abs(p.x + q.x) < 1e-9 && Math.abs(p.y - q.y) < 1e-9 && Math.abs(p.z - q.z) < 1e-9, `part ${b} mirrors part ${a}: ${p.toArray()} / ${q.toArray()}`);
  }
  assert.equal(mirrorPart(robot, 4).why, 'side', 'the other side is taken now');
});

test('limits: 30 parts, eight brain ports, one brain', () => {
  assert.equal(whyNot(starterRobot(), ['claw']), null);
  assert.equal(whyNot(starterRobot(), ['brain']), 'brain');
  let r = starterRobot();
  for (const s of ['left', 'right', 'front', 'top-front-left', 'top-front-right']) {
    const added = addPart(r, { part: 'servo-disk', on: [1, s] });
    assert.equal(added.why, undefined, `servo on ${s} fits`);
    r = added.robot;
  }
  assert.equal(addPart(r, { part: 'servo-disk', on: [2, 'right'] }).why, 'ports', `the brain runs ${BRAIN_PORTS}`);
  assert.equal(addPart(r, { part: 'arm-short', on: [2, 'right'] }).why, undefined, 'a part without power still fits');
  const many = { ...starterRobot(), parts: Array.from({ length: MAX_PARTS }, (_, i) => ({ n: i + 1, part: 'arm-short', on: i ? [i, 'end'] : undefined })) };
  assert.equal(whyNot(many, ['arm-short']), 'full');
});

test('wires: only from a power source to a part that uses power, never twice', () => {
  const r = removePart(starterRobot(), 4).robot;
  assert.equal(addWire(r, 3, 1), r, 'already there');
  assert.equal(addWire(r, 1, 2), r, 'the chassis is not a source');
  assert.equal(addWire(r, 3, 2), r, 'the brain needs no wire');
  const cut = removeWire(r, 3, 1);
  assert.deepEqual(cut.wires, []);
  assert.deepEqual(addWire(cut, 3, 1).wires, [{ from: 3, to: 1 }]);
  assert.equal(removeWire(cut, 3, 1), cut);
});

test('wires: one source can feed several parts, and a part can get a second wire from another source', () => {
  const { robot, n } = addPart(starterRobot(), { part: 'power-aa', on: [1, 'top-back-left'] });
  assert.deepEqual(robot.wires.filter(w => w.from === 3).map(w => w.to), [1, 4, 6], 'the first battery feeds three parts');
  const both = addWire(robot, n, 1);
  assert.deepEqual(both.wires.filter(w => w.to === 1), [{ from: 3, to: 1 }, { from: n, to: 1 }], 'the wheels get a wire from each battery');
  // a plug moved to another part (wiring mode): out of one port and into another, as one change
  const moved = addWire(removeWire(both, n, 1), n, 4);
  assert.deepEqual(moved.wires.filter(w => w.from === n), [{ from: n, to: 4 }]);
});

test('undo gives the robots back newest first, and forgets very old ones', () => {
  const h = createHistory(), a = starterRobot(), b = turnPart(a, 4);
  assert.equal(h.canUndo, false);
  h.remember(a); h.remember(b);
  assert.equal(h.undo(), b);
  assert.equal(h.undo(), a);
  assert.equal(h.undo(), null);
  for (let i = 0; i < 100; i++) h.remember({ i });
  let count = 0;
  while (h.undo()) count++;
  assert.equal(count, 40);
});

test('the owner\'s robot from the play test – four Hjól, servo, arm, servo, claw (5 ports: a side of wheels is one) – can be built, part by part', () => {
  const want = BUILDS.armBoxCar();
  let r = { ...want, parts: [want.parts[0]], wires: [], lastN: 1 };
  for (const { part, on, turn } of want.parts.slice(1)) {
    const added = addPart(r, { part, on, turn });
    assert.equal(added.why, undefined, `${part} on ${on} fits`);
    r = added.robot;
  }
  for (const { from, to } of want.wires) r = addWire(r, from, to);
  assert.equal(r.wires.length, 7, 'every part that uses power has its wire');
  assert.equal(portsOf(r), 5, 'its two sides of wheels are two ports');
  const more = addPart(r, { part: 'servo-disk', on: [6, 'right'] });
  assert.equal(more.why, undefined, 'a second arm still fits');
  assert.equal(addPart(more.robot, { part: 'claw', on: [6, 'front'] }).why, undefined, 'and a claw on its face: 7 of 8 ports');
});
