/* Unit tests for the motion arrow (src/workshop/motion.js): which joints move a part, the wiggle's swing, the arrow's
   shapes, and that showing it never changes the robot (its bodies are back in place and its meshes gone after). Uses
   the real part catalogue and the starter robot (servo on the brain's ear, arm on the horn, claw on the arm). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three/webgpu';
import '../../src/parts/index.js';
import { buildRobot } from '../../src/parts/build.js';
import { starterRobot } from '../../src/parts/starter.js';
import { addPart, turnPart } from '../../src/workshop/edit.js';
import { motionOf, motionThere, swingAt, arrowShapes, swingMark, createMotion } from '../../src/workshop/motion.js';
import { socketSpots, seatOn } from '../../src/workshop/place.js';
import { PARTS } from '../../src/parts/registry.js';

/** Fail on any problem the build reports. */
const strict = (code, detail) => assert.fail(`${code} ${detail}`);

/** The starter robot, built. */
const starter = () => buildRobot(starterRobot(), strict);

test('a servo shows its own joint; the arm and claw on it show the servo, the claw its fingers too', () => {
  const built = starter(), servo = motionOf(built, 4);
  assert.equal(servo.length, 1);
  const [j] = servo;
  assert.equal(j.key, '4:disk');
  assert.equal(j.kind, 'servo');
  assert.ok(Math.abs(j.axis.length() - 1) < 1e-9 && Math.abs(j.out.length() - 1) < 1e-9, 'unit axis and way out');
  assert.ok(Math.abs(j.axis.dot(j.out)) < 1e-6, 'the way out is square to the axis');
  assert.deepEqual([j.lo, j.hi], [-Math.PI * 0.75, Math.PI * 0.75], "the servo's limits");
  assert.ok(j.radius > 3, `the arc reaches round the arm and claw (${j.radius.toFixed(2)})`);
  assert.deepEqual(motionOf(built, 5).map(x => x.key), ['4:disk'], 'the arm rides on the servo: its motion');
  assert.deepEqual(motionOf(built, 6).map(x => `${x.key} ${x.kind}`), ['6:fingerL finger', '6:fingerR finger'], 'the claw: its fingers');
  assert.deepEqual(motionOf(built, 2), [], 'the brain does not move');
  assert.deepEqual(motionOf(built, 99), [], 'no such part');
  assert.ok(motionOf(built, 1).every(x => x.kind === 'motor' && x.hi - x.lo > Math.PI), "the base's wheels: nearly all the way round");
});

test('an arm on the top of a servo only twists (a small arc round it); on the horn it swings far out', () => {
  let robot = starterRobot();
  ({ robot } = addPart(robot, { part: 'servo-disk', on: [1, 'front'] }));
  const servo = robot.lastN;
  const top = addPart(robot, { part: 'arm-short', on: [servo, 'disk'] }), horn = addPart(robot, { part: 'arm-short', on: [servo, 'horn'] });
  const twist = motionOf(buildRobot(top.robot, strict), top.n)[0], swing = motionOf(buildRobot(horn.robot, strict), horn.n)[0];
  assert.ok(twist.radius < 1, `twisting: a small arc (${twist.radius.toFixed(2)})`);
  assert.ok(twist.along > 1, 'round the arm, up along the axis');
  assert.ok(swing.radius > 2, `swinging: the arc goes through the arm's tip (${swing.radius.toFixed(2)})`);
});

test('before it is placed, a part held over a ring shows the motion it will have there: the same arc as once it is on', () => {
  let { robot } = addPart(starterRobot(), { part: 'servo-disk', on: [1, 'front'] });
  const servo = robot.lastN, built = buildRobot(robot, strict), def = PARTS.get('arm-short');
  for (const socket of ['disk', 'horn']) {
    const spot = socketSpots(robot, built).find(s => s.n === servo && s.socket === socket);
    const before = motionThere(built, spot.body, seatOn(spot, def).matrix, def.size);
    const placed = addPart(robot, { part: 'arm-short', on: [servo, socket] }), after = motionOf(buildRobot(placed.robot, strict), placed.n)[0];
    assert.equal(before.key, after.key);
    assert.ok(Math.abs(before.radius - after.radius) < 0.3, `${socket}: the arc's radius ${before.radius.toFixed(2)} ≈ ${after.radius.toFixed(2)}`);
    assert.ok(before.out.dot(after.out) > 0.9 && Math.abs(before.along - after.along) < 0.3, `${socket}: through the same tip`);
  }
});

test('a preview stays, still, until cleared (no wiggle, no fading away)', () => {
  let { robot } = addPart(starterRobot(), { part: 'servo-disk', on: [1, 'front'] });
  const built = buildRobot(robot, strict), def = PARTS.get('arm-short');
  const spot = socketSpots(robot, built).find(s => s.n === robot.lastN && s.socket === 'horn');
  const motion = createMotion({ calm: () => false }), before = built.group.children.length;
  const homes = built.bodies.map(b => b.node.position.clone());
  motion.preview(built, [motionThere(built, spot.body, seatOn(spot, def).matrix, def.size)]);
  for (let i = 0; i < 600; i++) motion.update(1 / 60);
  assert.ok(motion.busy && motion.showing === null && built.group.children.length === before + 2, "still there after 10 s (a preview is not a part's arrow)");
  assert.ok(built.bodies.every((b, i) => b.node.position.equals(homes[i])), 'nothing wiggled');
  motion.clear();
  assert.ok(!motion.busy && built.group.children.length === before);
});

test("a ring that swings wears two curved arrows along its swing: round the joint's axis, clear of the ring", () => {
  const { robot } = addPart(starterRobot(), { part: 'servo-disk', on: [1, 'front'] });
  const horn = socketSpots(robot, buildRobot(robot, strict)).find(s => s.n === robot.lastN && s.socket === 'horn');
  const { pivot, axis } = horn.turns, pos = swingMark(horn, horn.turns).getAttribute('position'), p = new Vector3();
  const radial = v => { const d = v.clone().sub(pivot); return d.addScaledVector(axis, -d.dot(axis)).length(); };
  let near = Infinity, sides = new Set();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    assert.ok(Math.abs(radial(p) - radial(horn.pos)) < 0.3, 'on the arc it swings in');
    near = Math.min(near, p.distanceTo(horn.pos));
    sides.add(Math.sign(p.clone().sub(horn.pos).dot(new Vector3().crossVectors(axis, horn.normal))));
  }
  assert.ok(pos.count > 50 && near > horn.radius * 0.9, `clear of the ring (${near.toFixed(2)})`);
  assert.ok(sides.has(1) && sides.has(-1), 'on both sides of it');
});

test('Snúa turns the arrow with the part: a quarter turn of the servo turns its way out a quarter', () => {
  let robot = starterRobot();
  ({ robot } = addPart(robot, { part: 'servo-disk', on: [1, 'front'] }));
  const servo = robot.lastN;
  ({ robot } = addPart(robot, { part: 'arm-short', on: [servo, 'horn'] }));
  const before = motionOf(buildRobot(robot, strict), servo)[0], after = motionOf(buildRobot(turnPart(robot, servo), strict), servo)[0];
  assert.ok(before.axis.distanceTo(after.axis) < 1e-6, 'the same axis (the servo turns round it)');
  assert.ok(Math.abs(before.out.dot(after.out)) < 0.2, 'the arm points another way: the arrow turned with it');
});

test('the wiggle: still at the ends, out to one side and through to the other, inside the limits', () => {
  const finger = { kind: 'finger', lo: -0.12, hi: 0.7 }, servo = { kind: 'servo', lo: -Math.PI * 0.75, hi: Math.PI * 0.75 };
  const wheel = { kind: 'motor', lo: -2.9, hi: 2.9 };
  for (const j of [finger, servo, wheel]) {
    const angles = Array.from({ length: 200 }, (_, i) => swingAt(j, i / 100));
    assert.equal(angles[0], 0);
    assert.equal(angles.at(-1), 0);
    assert.ok(angles.every(a => a >= j.lo && a <= j.hi), 'inside the limits');
    assert.ok(Math.max(...angles) > 0.05 && Math.min(...angles) < 0, 'both ways');
    assert.ok(angles.findIndex(a => a > 0.01) < angles.findIndex(a => a < -0.01), 'out first, then the other way');
  }
  assert.ok(Math.max(...Array.from({ length: 200 }, (_, i) => swingAt(servo, i / 100))) <= 0.6, 'a small wiggle');
});

test("the arrow's shapes: every vertex has a place, a colour and its motion numbers, all finite", () => {
  const built = starter(), shapes = arrowShapes([...motionOf(built, 4), ...motionOf(built, 6)]);
  for (const g of [shapes.line, shapes.fan]) {
    const n = g.attributes.position.count;
    assert.ok(n > 100);
    assert.equal(g.attributes.color.count, n);
    assert.equal(g.attributes.motion.count, n);
    assert.ok([...g.attributes.position.array, ...g.attributes.motion.array].every(Number.isFinite));
    assert.ok([...g.index.array].every(i => i < n));
    g.dispose();
  }
});

test('showing the arrow only borrows the robot: the wiggle moves the arm, then all is back and the arrow gone', () => {
  const built = starter(), motion = createMotion({ calm: () => false });
  const homes = built.group.children.map(node => [node, node.position.clone(), node.quaternion.clone()]);
  const children = built.group.children.length;
  assert.equal(motion.show(built, 2), false, 'nothing to show for the brain');
  assert.equal(motion.show(built, 5), true);
  assert.equal(built.group.children.length, children + 2, 'the arrow rides on the robot');
  assert.equal(motion.showing, 5);
  const disk = built.bodies.find(b => b.key === '4:disk').node, claw = built.bodies.find(b => b.key === '6:fingerL').node;
  motion.update(0.7);
  assert.ok(disk.quaternion.angleTo(homes.find(h => h[0] === disk)[2]) > 0.2, 'mid-wiggle the disk has turned');
  assert.ok(claw.position.distanceTo(homes.find(h => h[0] === claw)[1]) > 0.5, 'and the claw on the arm swings with it');
  for (let i = 0; i < 60; i++) motion.update(0.1);
  assert.equal(motion.busy, false, 'it fades by itself');
  assert.equal(built.group.children.length, children, 'its meshes are gone');
  for (const [node, position, quaternion] of homes) {
    assert.ok(node.position.equals(position) && node.quaternion.equals(quaternion), `${node.name} is back in place`);
  }
  motion.show(built, 4);
  motion.update(0.7);
  motion.clear();
  assert.ok(disk.quaternion.equals(homes.find(h => h[0] === disk)[2]), 'cleared mid-wiggle: back in place at once');
});

test('with calm motion nothing wiggles', () => {
  const built = starter(), motion = createMotion({ calm: () => true }), disk = built.bodies.find(b => b.key === '4:disk').node;
  motion.show(built, 4);
  motion.update(0.7);
  assert.equal(disk.quaternion.w, 1);
  motion.clear();
});
