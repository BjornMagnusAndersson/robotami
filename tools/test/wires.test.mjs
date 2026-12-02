/* Unit tests for power and wires: the power rule (src/sim/power.js) and where cables run (src/parts/wires.js),
   on the real starter robot. The cable check against the robot's body is in tools/validate.mjs (cableFindings). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three/webgpu';
import { PARTS } from '../../src/parts/index.js';
import { buildRobot } from '../../src/parts/build.js';
import { starterRobot } from '../../src/parts/starter.js';
import { needsPower, poweredParts } from '../../src/sim/power.js';
import { wireRoutes, curvePoints, unpluggedPoints, SPAN_SAMPLES } from '../../src/parts/wires.js';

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
