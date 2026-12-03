/* Unit tests for the build screen's next goal (src/workshop/goal.js): what Hannes suggests building next, asked with
   nothing chosen – an arm, then a tool on it, then wires, then a drive. Uses the real part catalogue. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { PARTS } from '../../src/parts/registry.js';
import { starterRobot } from '../../src/parts/starter.js';
import { addPart, addWire, removePart } from '../../src/workshop/edit.js';
import { newRobot } from '../../src/workshop/garage.js';
import { nextGoal, isArm } from '../../src/workshop/goal.js';
import { T } from '../../src/text/is.js';
import { BUILDS } from '../builds.mjs';

test('arms are the short and the long arm (a servo or turntable moves them, they do not move by themselves)', () => {
  assert.deepEqual(PARTS.all().filter(isArm).map(d => d.id), ['arm-short', 'arm-long']);
});

test('one goal at a time: an arm, a tool on its end, the wires, then a drive', () => {
  let robot = BUILDS.bareServo();
  assert.equal(nextGoal(robot), 'goalArm', 'a servo but no arm');
  ({ robot } = addPart(robot, { part: 'arm-short', on: [4, 'horn'] }));
  const arm = robot.lastN;
  assert.equal(nextGoal(robot), 'goalTool', 'an arm with nothing on its end');
  ({ robot } = addPart(robot, { part: 'claw', on: [arm, 'end'] }));
  const claw = robot.lastN;
  assert.equal(nextGoal(robot), 'goalWire', 'the claw has no wire');
  robot = addWire(robot, 3, claw);
  assert.equal(nextGoal(robot), 'goalDrive', 'all wired: go and drive');
  assert.equal(nextGoal(starterRobot()), 'goalDrive', 'the starter robot is ready to drive');
  assert.equal(nextGoal(removePart(starterRobot(), 6).robot), 'goalTool', 'the starter without its claw');
  assert.equal(nextGoal(starterRobot(), true), 'goalBalance', 'a robot that tips: its balance comes first');
});

test('a tool anywhere but on an arm does not count; a new base with a brain wants an arm first', () => {
  const { robot } = addPart(BUILDS.bareServo(), { part: 'claw', on: [4, 'disk'] });
  assert.equal(nextGoal(robot), 'goalArm');
  const fresh = newRobot('chassis-plate', { id: 'r', name: 'r' });
  assert.equal(nextGoal(fresh), 'goalArm');
  assert.equal(nextGoal({ ...fresh, parts: [...fresh.parts, { n: 99, part: 'part-from-the-future', on: [1, 'top'] }] }), 'goalArm', 'unknown parts are left out');
});

test('every goal is something Hannes can say, in at most 7 words', () => {
  for (const key of ['goalBalance', 'goalArm', 'goalTool', 'goalWire', 'goalDrive']) {
    const line = T.hannesSays[key];
    assert.ok(line && line.split(/\s+/).filter(w => /\p{L}/u.test(w)).length <= 7, `${key}: "${line}"`);
  }
});
