/* Unit tests for the build screen's next goal (src/workshop/goal.js): what Hannes suggests building next, asked with
   nothing chosen – an arm, then a tool on it, then wires, then a drive – and when he says that a robot would tip (not
   while he is still adding parts, D-076). Uses the real part catalogue and the real weight view. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { PARTS } from '../../src/parts/registry.js';
import { starterRobot } from '../../src/parts/starter.js';
import { addPart, addWire, removePart } from '../../src/workshop/edit.js';
import { newRobot } from '../../src/workshop/garage.js';
import { nextGoal, isArm, createTipWatch, TIP_WAIT } from '../../src/workshop/goal.js';
import { buildRobot } from '../../src/parts/build.js';
import { balanceOf } from '../../src/workshop/balance.js';
import { T } from '../../src/text/is.js';
import { BUILDS } from '../builds.mjs';

test('arms are the short and the long arm and the tentacle (a servo or turntable moves them, they do not move by themselves)', () => {
  assert.deepEqual(PARTS.all().filter(isArm).map(d => d.id), ['arm-short', 'arm-long', 'arm-tentacle']);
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

test('a robot whose parts need power but has no power source: a battery first (there is nothing to lay a wire from)', () => {
  const car = newRobot('chassis-car3', { id: 'r', name: 'r' });
  assert.equal(nextGoal(car), 'goalBattery', 'a new car from the garage: its motor needs a battery, not a wire');
  const { robot } = addPart(car, { part: 'power-aa', on: [1, 'back'] });
  assert.equal(nextGoal(robot), 'goalArm', 'with a battery box on: the next idea');
  assert.equal(nextGoal(addPart(newRobot('chassis-plate', { id: 'p', name: 'p' }), { part: 'servo-disk', on: [1, 'top-front'] }).robot), 'goalBattery', 'a plate with a servo');
  assert.equal(nextGoal(car, true), 'goalBalance', 'a robot that tips: its balance still comes first');
});

test('every goal is something Hannes can say, in at most 7 words', () => {
  for (const key of ['goalBalance', 'goalBattery', 'goalArm', 'goalTool', 'goalWire', 'goalDrive']) {
    const line = T.hannesSays[key];
    assert.ok(line && line.split(/\s+/).filter(w => /\p{L}/u.test(w)).length <= 7, `${key}: "${line}"`);
  }
});

test('the tipping warning: never before a robot has tipped in the hall (not on Prófa either); after that it waits while he builds – a plate with one wheel, then the other, then a caster – until he pauses', () => {
  const watch = createTipWatch();
  /** The robot was changed to `robot`: weighed as the build screen does it. */
  const change = robot => watch.weighed(balanceOf(buildRobot(robot, () => {})).worst.verdict === 'red');
  /** `seconds` in the build screen, a frame every 1/30 s (holding: a part in his finger); true if Hannes spoke. */
  const wait = (seconds, holding = false) => {
    let said = false;
    for (let t = 0; t < seconds * 30; t++) said = watch.wait(1 / 30, holding) || said;
    return said;
  };
  let robot = newRobot('chassis-plate', { id: 'r', name: 'r' });
  ({ robot } = addPart(robot, { part: 'mover-wheel', on: [1, 'left'] }));
  change(robot);
  assert.equal(wait(120), false, 'it would tip, but nothing has happened yet: not a word, however long he waits');
  watch.tipped();                                   // he took it to the hall and it fell over
  robot = newRobot('chassis-plate', { id: 'r', name: 'r' });
  change(robot);
  assert.equal(wait(60), false, 'a bare plate stands: nothing to say');
  ({ robot } = addPart(robot, { part: 'mover-wheel', on: [1, 'left'] }));
  change(robot);
  assert.equal(wait(8), false, 'one wheel on (it would tip): he is still building – not a word');
  assert.equal(wait(30, true), false, 'dragging the next part about for a long time is not a pause');
  ({ robot } = addPart(robot, { part: 'mover-wheel', on: [1, 'right'] }));
  change(robot);
  assert.equal(wait(TIP_WAIT - 1), false, 'two wheels (still tips): a little under the wait – not yet');
  ({ robot } = addPart(robot, { part: 'mover-caster', on: [1, 'bottom-front'] }));
  change(robot);
  assert.equal(wait(120), false, 'a caster under its front: it stands – never a word');
  // he takes the caster off again and leaves it like that: after the wait Hannes says it, once
  robot = removePart(robot, robot.parts.find(p => p.part === 'mover-caster').n).robot;
  change(robot);
  assert.equal(wait(TIP_WAIT + 1), true, `${TIP_WAIT} s without a change: Hannes says it`);
  assert.equal(wait(60), false, 'once: not again');
  change(robot);
  assert.equal(wait(TIP_WAIT + 1), false, 'not after another change that still tips');
  change(newRobot('chassis-plate', { id: 'r', name: 'r' }));         // (undo back to the bare plate: it stands)
  change(robot);
  assert.equal(wait(TIP_WAIT + 1), true, 'it stood in between and tips anew: worth saying again');
});
