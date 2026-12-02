/* Unit tests for power and wires: the power rule (src/sim/power.js) and where cables run (src/parts/wires.js),
   on the real starter robot and on robots with a part in a cable's way. The cable check against the robot's body is
   in tools/validate.mjs (cableFindings). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three/webgpu';
import { PARTS } from '../../src/parts/index.js';
import { buildRobot } from '../../src/parts/build.js';
import { starterRobot } from '../../src/parts/starter.js';
import { needsPower, poweredParts } from '../../src/sim/power.js';
import { wireRoutes, curvePoints, unpluggedPoints, span, insideRobot, SPAN_SAMPLES, MAX_POINTS } from '../../src/parts/wires.js';
import { cableFindings } from '../validate.mjs';

const starter = buildRobot(starterRobot(), () => {});

test('only parts that use power need a wire: motors, servos, claws and tools do; the brain, bodies, casters, arms, scoops and batteries do not', () => {
  const needs = Object.fromEntries(PARTS.all().map(p => [p.id, needsPower(p)]));
  assert.deepEqual(needs, {
    'chassis-car3': true, 'chassis-car4': true, 'chassis-plate': false, 'chassis-box': false, brain: false, 'power-aa': false,
    'servo-disk': true, 'mover-wheel': true, 'mover-wheel-big': true, 'mover-caster': false, 'arm-short': false, claw: true,
    'arm-long': false, turntable: true, gripper: true, scoop: false, flipper: true, spinner: true,
  });
});

test('a part works only while a wire from a power source reaches it', () => {
  const robot = starter.robot;
  assert.deepEqual([...poweredParts(robot)].sort(), [1, 4, 6]);
  assert.deepEqual([...poweredParts(robot, robot.wires.filter(w => w.to !== 1))].sort(), [4, 6], 'wheels unplugged');
  assert.deepEqual([...poweredParts(robot, [])], [], 'nothing plugged in');
  assert.deepEqual([...poweredParts(robot, [{ from: 2, to: 1 }])], [], 'the brain gives no power');
  assert.deepEqual([...poweredParts(robot, [{ from: 3, to: 5 }])], [], 'an arm takes no power');
});

test("the starter's cables: straight out of each port, one segment per body, crossing the arm's joint on its axis", () => {
  const routes = wireRoutes(starter);
  assert.deepEqual(routes.map(r => [r.from, r.to, r.segments.map(s => s.key)]), [[3, 1, ['main']], [3, 4, ['main']], [3, 6, ['main', '4:disk']]]);
  for (const r of routes) {
    const first = r.segments[0].points, last = r.segments.at(-1).points;
    assert.ok(first[0].equals(r.source.pos) && last.at(-1).equals(r.plug.pos), `wire ${r.from}→${r.to} runs port to port`);
    assert.ok(first[1].clone().sub(first[0]).normalize().distanceTo(r.source.dir) < 1e-9, 'it leaves the battery along its port direction');
    assert.ok(last.at(-2).clone().sub(last.at(-1)).normalize().distanceTo(r.plug.dir) < 1e-9, 'it enters the part along its port direction');
  }
  // the claw's cable crosses the servo's joint on the joint's axis (so that point stays put while the arm turns),
  // outside the servo's disk, and both segments meet there
  const claw = routes[2], joint = claw.joints[0], servo = starter.bodies.find(b => b.key === '4:disk');
  const pivot = new Vector3().setFromMatrixPosition(servo.frame), off = joint.pos.clone().sub(pivot);
  assert.ok(off.clone().cross(servo.joint.axis).length() < 1e-9, 'on the axis');
  assert.ok(off.length() > 0.5, `outside the disk (${off.length().toFixed(2)} from the pivot)`);
  assert.ok(claw.segments[0].points.at(-1).equals(joint.pos) && claw.segments[1].points[0].equals(joint.pos), 'the segments meet at the joint');
});

test('a cable curve runs through its control points; an unplugged plug hangs out of its port', () => {
  const route = wireRoutes(starter)[0], points = route.segments[0].points;
  const out = Array.from({ length: 30 }, () => new Vector3());
  const n = curvePoints(points, out);
  assert.equal(n, (points.length - 1) * SPAN_SAMPLES + 1);
  assert.ok(out[0].distanceTo(points[0]) < 1e-9 && out[n - 1].distanceTo(points.at(-1)) < 1e-9, 'from the first point to the last');
  for (let i = 1; i < n; i++) assert.ok(out[i].distanceTo(out[i - 1]) < 1, 'without jumps');
  const pulled = unpluggedPoints(route);
  assert.equal(pulled.length, points.length, 'the same number of points (the cable reuses its buffers)');
  assert.ok(pulled.at(-1).distanceTo(route.plug.pos) > 0.7, 'the plug end is out of the port');
});

/** A car with a battery on one of its top sockets (turned `turn`) and a brain in the middle, the battery wired to the car. */
const carWithBrain = (socket, turn = 0) => buildRobot({
  id: 'w', parts: [{ n: 1, part: 'chassis-car3' }, { n: 2, part: 'power-aa', on: [1, socket], turn }, { n: 3, part: 'brain', on: [1, 'top'] }],
  wires: [{ from: 2, to: 1 }],
}, () => {});

test('a part in the way: the cable goes round it instead of through it, the same way every time (B-012)', () => {
  const built = carWithBrain('top-front-right', 0), route = wireRoutes(built)[0];
  // the plain arch from the battery at the front to the car's port at the back runs straight through the brain
  const { source, plug } = route, plain = span(source.pos, source.dir, plug.pos, plug.dir);
  const out = Array.from({ length: (MAX_POINTS - 1) * SPAN_SAMPLES + 1 }, () => new Vector3());
  assert.ok(out.slice(0, curvePoints(plain, out)).some(p => insideRobot(built, p, 0.1)), 'without the robot the arch would pass through the brain');
  assert.deepEqual(cableFindings(built), [], 'the routed cable stays outside every part');
  const points = route.segments[0].points;
  assert.ok(points.length > plain.length && points.length <= MAX_POINTS, `it got bends of its own (${points.length} control points)`);
  assert.ok(points[0].equals(source.pos) && points.at(-1).equals(plug.pos), 'still port to port');
  const again = wireRoutes(carWithBrain('top-front-right', 0))[0].segments[0].points;
  assert.deepEqual(again.map(p => p.toArray()), points.map(p => p.toArray()), 'the same robot gets the very same route');
});

test("a part that covers a port: the cable can't help running into it there, and the check says so", () => {
  assert.match(cableFindings(carWithBrain('top-back-right', 2)).join(), /wire 2→1: the cable passes through the robot next to its port/);
  assert.deepEqual(cableFindings(carWithBrain('top-back-left', 0)), [], 'beside the port it is clean');
});
