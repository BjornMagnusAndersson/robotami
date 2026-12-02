/* Unit tests for power and wires: the power rule (src/sim/power.js) and where cables run (src/parts/wires.js),
   on the real starter robot, the example builds and robots with a part in a cable's way: cables lie on the body's
   skin, held down by clips. The cable check against the robot's body is in tools/validate.mjs (cableFindings). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three/webgpu';
import { PARTS } from '../../src/parts/index.js';
import { buildRobot } from '../../src/parts/build.js';
import { starterRobot } from '../../src/parts/starter.js';
import { needsPower, poweredParts } from '../../src/sim/power.js';
import { wireRoutes, curvePoints, unpluggedPoints, span, insideRobot, densify, GAP, RADIUS, SPAN_SAMPLES, MAX_POINTS } from '../../src/parts/wires.js';
import { cableFindings } from '../validate.mjs';
import { BUILDS } from '../builds.mjs';

const starter = buildRobot(starterRobot(), () => {});
const examples = { starter: starterRobot, ...BUILDS };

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

test("cable management: away from its ends a cable lies on its own body's skin, never sunk into a part", () => {
  for (const [name, make] of Object.entries(examples)) {
    const built = buildRobot(make(), () => {});
    let on = 0, all = 0;
    for (const r of wireRoutes(built)) {
      for (const seg of r.segments) {
        const own = { bodies: built.bodies.filter(b => b.key === seg.key) };    // the skin it may lie on: its own body's
        const ends = [r.source.pos, r.plug.pos, ...r.joints.map(j => j.pos)];
        for (const p of densify(seg.points, 0.1)) {
          if (ends.some(e => e.distanceTo(p) < 0.8)) continue;                   // it rises out of its plugs and bushings there
          all++;
          if (insideRobot(own, p, GAP + 0.05)) on++;
          assert.ok(!insideRobot(built, p, RADIUS - 0.01), `${name}: wire ${r.from}→${r.to} sinks into the robot at ${p.toArray().map(v => v.toFixed(2))}`);
        }
      }
    }
    // measured 50 % (the flipper car: its cables cross over to the flipper) to 100 % (the 4-wheeler's
    // one short cable is all ends)
    assert.ok(!all || on / all > 0.45, `${name}: ${(100 * on / all).toFixed(0)} % of its cables lie on the skin`);
  }
});

test('clips hold the cables down: on the skin, across the cable, at most 1.3 apart where the cable lies on the skin', () => {
  let count = 0;
  for (const [name, make] of Object.entries(examples)) {
    const built = buildRobot(make(), () => {});
    for (const r of wireRoutes(built)) {
      for (const seg of r.segments) {
        const own = { bodies: built.bodies.filter(b => b.key === seg.key) };
        seg.clips.forEach((c, i) => {
          count++;
          const foot = c.pos.clone().addScaledVector(c.up, -GAP);               // where its feet stand
          assert.ok(insideRobot(own, foot, 0.03) && !insideRobot(own, foot, -0.03), `${name}: a clip of wire ${r.from}→${r.to} stands on the skin`);
          assert.ok(Math.abs(c.up.dot(c.along)) < 1e-6 && Math.abs(c.up.length() - 1) < 1e-6, 'it stands up straight across the cable');
          const before = seg.clips[i - 1];
          if (before) assert.ok(before.pos.distanceTo(c.pos) >= 0.6 - 1e-9, `${name}: clips at least 0.6 apart`);
          const lying = before?.at === c.at && densify([before.pos, c.pos], 0.1).every(p => insideRobot(own, p, GAP + 0.03));
          if (lying) assert.ok(before.pos.distanceTo(c.pos) <= 1.3 + 1e-9, `${name}: clips on one run on the skin at most 1.3 apart`);
        });
      }
    }
  }
  assert.ok(count > 40, `the example robots have ${count} clips`);
});

test('the same robot gets the very same cables every time (worked out again, not remembered)', () => {
  const first = wireRoutes(buildRobot(BUILDS.crane(), () => {}));
  for (const make of Object.values(examples)) wireRoutes(buildRobot({ ...make(), wires: [] }, () => {}));   // 9 other robots: the crane's routes are forgotten
  const again = wireRoutes(buildRobot(BUILDS.crane(), () => {}));
  assert.notEqual(again, first, 'worked out again');
  const flat = routes => routes.map(r => r.segments.map(s => [s.key, s.points.map(p => p.toArray()), s.clips.map(c => c.pos.toArray())]));
  assert.deepEqual(flat(again), flat(first));
});

test('an unplugged cable keeps its way up to its last clip, then hangs out of its port', () => {
  for (const route of [wireRoutes(starter)[2], ...wireRoutes(buildRobot(BUILDS.boxCar(), () => {}))]) {
    const pulled = unpluggedPoints(route), clip = route.segments.at(-1).clips.at(-1);
    assert.ok(pulled.at(-1).distanceTo(route.plug.pos) > 0.7, 'the plug end is out of the port');
    const hangs = clip ? pulled.findIndex(p => p.equals(clip.pos)) : 1;          // where it starts to hang
    assert.ok(hangs > 0, 'it still runs through its last clip');
    for (let i = hangs + 1; i < pulled.length; i++) assert.ok(pulled[i].distanceTo(pulled[i - 1]) < 0.3, 'it hangs in a smooth curve');
  }
});

/** A car with a battery on one of its top sockets (turned `turn`) and a brain in the middle, the battery wired to the car. */
const carWithBrain = (socket, turn = 0) => buildRobot({
  id: 'w', parts: [{ n: 1, part: 'chassis-car3' }, { n: 2, part: 'power-aa', on: [1, socket], turn }, { n: 3, part: 'brain', on: [1, 'top'] }],
  wires: [{ from: 2, to: 1 }],
}, () => {});

test('a part in the way: the cable goes round it instead of through it (B-012)', () => {
  const built = carWithBrain('top-front-right', 0), route = wireRoutes(built)[0];
  // the plain arch from the battery at the front to the car's port at the back runs straight through the brain
  const { source, plug } = route, plain = span(source.pos, source.dir, plug.pos, plug.dir);
  const out = Array.from({ length: (MAX_POINTS - 1) * SPAN_SAMPLES + 1 }, () => new Vector3());
  assert.ok(out.slice(0, curvePoints(plain, out)).some(p => insideRobot(built, p, 0.1)), 'the plain arch would pass through the brain');
  assert.deepEqual(cableFindings(built), [], 'the routed cable stays outside every part');
  const points = route.segments[0].points;
  assert.ok(points[0].equals(source.pos) && points.at(-1).equals(plug.pos), 'still port to port');
});

test("a part that covers a port: the cable can't help running into it there, and the check says so", () => {
  assert.match(cableFindings(carWithBrain('top-back-right', 2)).join(), /wire 2→1: the cable passes through the robot next to its port/);
  assert.deepEqual(cableFindings(carWithBrain('top-back-left', 0)), [], 'beside the port it is clean');
});
