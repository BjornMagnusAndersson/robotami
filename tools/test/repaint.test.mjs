/* Unit tests for repainting saved robot data (src/workshop/repaint.js): which parts a paint goes on (mirror twins),
   changing only the paint, and keeping the first painted robot under its own id. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { twinOf, paintTargets, withPaint, keepRobot } from '../../src/workshop/repaint.js';
import { starterRobot } from '../../src/parts/starter.js';

const PAINT = { main: 'emerald', metal: 'steel', stripe: null };

/** A car with two shoulder servos, an arm on each, one claw, and parts from a newer game version. */
const twoArms = () => ({
  id: 'r1', v: 1, name: 'Tvíburi',
  parts: [
    { n: 1, part: 'chassis-car3', paint: { ...PAINT } },
    { n: 2, part: 'servo-disk', on: [1, 'left'], turn: 3, paint: { ...PAINT } },
    { n: 3, part: 'servo-disk', on: [1, 'right'], turn: 1, paint: { ...PAINT } },
    { n: 4, part: 'arm-short', on: [2, 'horn'], turn: 0, paint: { ...PAINT } },
    { n: 5, part: 'arm-short', on: [3, 'horn'], turn: 0 },
    { n: 6, part: 'claw', on: [4, 'end'], turn: 0, paint: { ...PAINT } },
    { n: 7, part: 'antenna-from-the-future', on: [1, 'top-front-left'], turn: 0, paint: { main: 'moonstone' }, extra: [1, 2] },
    { n: 8, part: 'antenna-from-the-future', on: [1, 'top-front-right'], turn: 0, paint: 'odd' },
    { n: 9, part: 'arm-short', on: [1, 'top'], turn: 0, paint: { ...PAINT } },
  ],
  wires: [{ from: 1, to: 2 }],
});

test('twins: the same part on the mirrored socket, and the children of twins', () => {
  const r = twoArms();
  assert.equal(twinOf(r, 2), 3);
  assert.equal(twinOf(r, 3), 2);
  assert.equal(twinOf(r, 4), 5, 'the arms on the two servos are twins');
  assert.equal(twinOf(r, 5), 4);
  assert.equal(twinOf(r, 7), 8, 'corner sockets mirror too (top-front-left ↔ top-front-right)');
  assert.equal(twinOf(r, 6), null, 'a claw with no claw on the other arm has no twin');
  assert.equal(twinOf(r, 9), null, 'a part on the middle has no twin');
  assert.equal(twinOf(r, 1), null, 'the root has no twin');
  assert.equal(twinOf(r, 99), null);
  assert.equal(twinOf(starterRobot(), 4), null, 'the starter robot has one arm');
});

test('twins: a damaged save with parents in a loop does not hang', () => {
  const r = { parts: [{ n: 1, part: 'a', on: [2, 'left'] }, { n: 2, part: 'a', on: [1, 'left'] }, null, 'x'] };
  assert.equal(twinOf(r, 1), null);
});

test('targets: the whole robot, or a part with its twin', () => {
  const r = twoArms();
  assert.deepEqual(paintTargets(r, null), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(paintTargets(r, 4), [4, 5]);
  assert.deepEqual(paintTargets(r, 6), [6]);
});

test('painting changes only the paint of the chosen parts and keeps everything else as saved', () => {
  const r = twoArms(), before = JSON.stringify(r);
  const out = withPaint(r, [4, 5, 7, 8], { main: 'ruby' });
  assert.equal(JSON.stringify(r), before, 'the robot passed in is not changed');
  assert.deepEqual(out.parts[3].paint, { main: 'ruby', metal: 'steel', stripe: null });
  assert.deepEqual(out.parts[4].paint, { main: 'ruby' }, 'missing slots stay missing (the part default is used)');
  assert.deepEqual(out.parts[6], { n: 7, part: 'antenna-from-the-future', on: [1, 'top-front-left'], turn: 0, paint: { main: 'ruby' }, extra: [1, 2] },
    'a part this version does not know keeps all its data');
  assert.deepEqual(out.parts[7].paint, { main: 'ruby' }, 'a damaged paint is replaced by a good one');
  assert.deepEqual(out.parts[0], r.parts[0]);
  assert.deepEqual({ ...out, parts: 0 }, { ...r, parts: 0 }, 'id, name, version and wires are untouched');
});

test('painting stripes: each part gets its own copy, and null takes them off', () => {
  const stripe = { pattern: 'chevron', color: 'pearl' };
  const out = withPaint(starterRobot(), [1, 2], { stripe });
  assert.deepEqual(out.parts[0].paint, { main: 'emerald', metal: 'gunmetal', stripe });
  assert.notEqual(out.parts[0].paint.stripe, out.parts[1].paint.stripe);
  assert.notEqual(out.parts[0].paint.stripe, stripe);
  assert.equal(out.parts[4].paint.stripe.pattern, 'racing', 'other parts keep their stripes');
  assert.equal(withPaint(out, [1], { stripe: null }).parts[0].paint.stripe, null);
});

test('the first painted robot is saved under its own id; later paints replace it', () => {
  const robots = [];
  keepRobot(robots, withPaint(starterRobot(), [1], { main: 'ruby' }), () => 'r-new');
  assert.equal(robots.length, 1);
  assert.equal(robots[0].id, 'r-new');
  assert.equal(robots[0].parts[0].paint.main, 'ruby');
  keepRobot(robots, withPaint(robots[0], [1], { main: 'onyx' }), () => 'r-other');
  assert.equal(robots.length, 1);
  assert.equal(robots[0].id, 'r-new', 'the id stays');
  assert.equal(robots[0].parts[0].paint.main, 'onyx');
});
