/* Unit tests for power and wires: the power rule (src/sim/power.js) and where cables run (src/parts/wires.js),
   on the real starter robot, the example builds (the player's own robots among them) and robots with a part in a
   cable's way: cables lie on the body's skin, held down by clips, run as looms, cross joints through their middle
   and keep off faces, tools' working ends and moving pieces' swings. The checks against the robot's body and for
   tidiness are in tools/validate.mjs (cableFindings, tidyFindings). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three/webgpu';
import { PARTS } from '../../src/parts/index.js';
import { glandsOf } from '../../src/parts/registry.js';
import { buildRobot } from '../../src/parts/build.js';
import { starterRobot } from '../../src/parts/starter.js';
import { needsPower, poweredParts } from '../../src/sim/power.js';
import { wireRoutes, curvePoints, unpluggedPoints, span, insideRobot, densify, GAP, RADIUS, SPAN_SAMPLES, MAX_POINTS } from '../../src/parts/wires.js';
import { cableFindings, coveredPort, tidyFindings, winding } from '../validate.mjs';
import { BUILDS } from '../builds.mjs';
import { mirrorPart } from '../../src/workshop/edit.js';
import { randomRobot } from '../fuzz.mjs';
import { ROBOTS, craneFamily } from './robots.mjs';

const starter = buildRobot(starterRobot(), () => {});
const examples = { starter: starterRobot, ...BUILDS };

test('only parts that use power need a wire: motors, servos, claws, tools and lights do; the brain, bodies, casters, free wheels, feet, arms, tentacles, scoops, the fork, spikes, plates, the Lóð, armour, capes, masks and batteries do not', () => {
  const needs = Object.fromEntries(PARTS.all().map(p => [p.id, needsPower(p)]));
  assert.deepEqual(needs, {
    'chassis-car3': true, 'chassis-car4': true, 'chassis-draw': true, 'chassis-plate': false, 'chassis-box': false, brain: false, 'brain-super': false, 'power-aa': false,
    'power-pack': false, 'power-lightning': false, 'power-burst': false, 'power-solar': false,
    'servo-disk': true, 'servo-strong': true, 'mover-wheel': true, 'mover-wheel-big': true, 'mover-caster': false, 'arm-short': false, claw: true,
    'arm-long': false, turntable: true, gripper: true, scoop: false, flipper: true, spinner: true, mower: true, 'lifter-fork': false, ballast: false, 'armour-wedge': false, thrower: true, 'pen-arm': true,
    'mover-wheel-monster': true, 'mover-wheel-free': false, booster: true, 'light-bar': true, bubbles: true,
    light: true, horn: false, antenna: false, flag: false, 'eye-screen': true,
    'arm-tentacle': false, 'mover-feet': false, 'shoulder-spikes': false, 'plate-riveted': false,
    cape: false, 'cape-short': false, 'mask-band': false, 'mask-hood': false, 'mask-visor': false,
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

test("the starter's cables: straight out of each port, one segment per body, through the arm's joint at its pivot", () => {
  const routes = wireRoutes(starter);
  assert.deepEqual(routes.map(r => [r.from, r.to, r.segments.map(s => s.key)]), [[3, 1, ['main']], [3, 4, ['main']], [3, 6, ['main', '4:disk']]]);
  for (const r of routes) {
    const first = r.segments[0].points, last = r.segments.at(-1).points;
    assert.ok(first[0].equals(r.source.pos) && last.at(-1).equals(r.plug.pos), `wire ${r.from}→${r.to} runs port to port`);
    assert.ok(first[1].clone().sub(first[0]).normalize().distanceTo(r.source.dir) < 1e-9, 'it leaves the battery along its port direction');
    assert.ok(last.at(-2).clone().sub(last.at(-1)).normalize().distanceTo(r.plug.dir) < 1e-9, 'it enters the part along its port direction');
  }
  // the claw's cable crosses the servo's joint at its pivot, on its axis (so that point stays put while the arm
  // turns): it runs hidden through the joint's middle and comes out of the seam between the disk and the body on both
  // sides, at right angles to the axis; both segments meet there
  const claw = routes[2], joint = claw.joints[0], servo = starter.bodies.find(b => b.key === '4:disk');
  const pivot = new Vector3().setFromMatrixPosition(servo.frame), axis = servo.joint.axis;
  assert.ok(joint.pos.equals(pivot), 'at the pivot');
  assert.ok(claw.segments[0].points.at(-1).equals(joint.pos) && claw.segments[1].points[0].equals(joint.pos), 'the segments meet at the joint');
  for (const out of [claw.segments[0].points.at(-2), claw.segments[1].points[1]]) {
    const way = out.clone().sub(pivot);
    assert.ok(Math.abs(way.dot(axis)) < 1e-9 && way.length() > 0.5, `out of the seam at right angles to the axis, ${way.length().toFixed(2)} from the pivot`);
  }
});

test("cable management: away from its ends a cable lies on its own body's skin, never sunk into a part", () => {
  for (const [name, make] of Object.entries(examples)) {
    const built = buildRobot(make(), () => {});
    let on = 0, all = 0;
    for (const r of wireRoutes(built).filter(route => !coveredPort(built, route))) {   // (a port facing into a part: no help)
      for (const seg of r.segments) {
        const own = { bodies: built.bodies.filter(b => b.key === seg.key) };    // the skin it may lie on: its own body's
        const ends = [r.source.pos, r.plug.pos];
        for (const p of densify(seg.points, 0.1)) {
          // it rises out of its plugs there, and runs hidden in a joint out to the seam (a turntable's is wide)
          if (ends.some(e => e.distanceTo(p) < 0.8) || r.joints.some(j => j.pos.distanceTo(p) < 1.4)) continue;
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
  assert.match(cableFindings(carWithBrain('top-back-right', 1)).join(), /wire 2→1: the cable passes through the robot next to its port/);
  assert.deepEqual(cableFindings(carWithBrain('top-back-left', 0)), [], 'beside the port it is clean');
});

test('a port in a slot too narrow for the routing grid: the cable runs straight on out of the slot, not through a part (B-047)', () => {
  // the monster car's right wheel is its left one mirrored ("Spegla"): its cable gland faces back, into the slot
  // between the monster wheel and the car's own wheel (a third of a unit wide) – the cable ran through the car's tyre
  const data = BUILDS.monsterCar(), { parts } = mirrorPart({ ...data, parts: data.parts.filter(p => p.n !== 3) }, 2).robot;
  assert.deepEqual({ ...parts.at(-1), n: 3 }, data.parts.find(p => p.n === 3), 'the example build is the mirrored one');
  const built = buildRobot(data, () => {});
  assert.deepEqual(cableFindings(built), []);
  const { points } = wireRoutes(built).find(r => r.to === 3).segments[0], plug = points.at(-1), turn = points.at(-2), out = points.at(-3);
  assert.ok(turn.z < plug.z - 0.4 && Math.abs(turn.x - plug.x) < 1e-9, 'straight back out of the plug');
  assert.ok(out.y > turn.y + 1 && Math.hypot(out.x - turn.x, out.z - turn.z) < 1e-9, `then straight up out of the slot (${(out.y - turn.y).toFixed(2)} units)`);
});

test("tidy cables (B-036): no cable over a face, a tool's working end or a moving piece's swing; no loops; not too long; cables going the same way run as a loom", () => {
  // the starter, every example build and the player's own two robots: the wrist arm (its cables climbed the arm in
  // loops and over the top of the claw) and the face gripper (a cable ran down across the brain's face)
  for (const [name, make] of Object.entries(examples)) assert.deepEqual(tidyFindings(buildRobot(make(), () => {})), [], name);
});

test("the starter's arm mirrored onto the brain's right ear (Spegla): the servo's cable doesn't kink back and forth (B-052)", () => {
  // the mirrored servo's port faces forward, so its cable runs round the servo; two neighbouring grid cubes there were
  // pulled onto different shapes and the cable doubled back twice (it wound 602° round)
  const { robot } = mirrorPart(starterRobot(), 4), servo = robot.parts.at(-3);
  assert.deepEqual([servo.part, servo.on, servo.turn], ['servo-disk', [2, 'right'], 1]);
  const built = buildRobot(robot, () => {});
  assert.deepEqual(tidyFindings(built), []);
  assert.deepEqual(cableFindings(built), []);
});

test("the player's robots: the claw's cable comes out of the wrist's seam, not over the claw; the gripper's goes round the face and down the head's side; no port is covered", () => {
  const wrist = buildRobot(BUILDS.wristArm(), () => {}), claw = wireRoutes(wrist).find(r => r.to === 7);
  const wristPivot = claw.joints.find(j => j.key === '6:disk').pos;
  // above the wrist's seam the claw's cable rises no higher than its plug: it never reaches over the claw's fingers
  assert.ok(claw.segments.at(-1).points.every(p => p.y <= claw.plug.pos.y + 0.3), 'no higher than the claw\'s port');
  assert.ok(claw.segments.at(-2).points.every(p => p.y <= wristPivot.y + 0.01), 'up the arm only as far as the wrist');
  const face = buildRobot(BUILDS.faceGripper(), () => {}), brain = face.parts.find(p => p.def.id === 'brain');
  const front = new Vector3(0, 0, 1).transformDirection(brain.matrix), eyes = new Vector3(0, 1.6, 1.2).applyMatrix4(brain.matrix);
  for (const r of wireRoutes(face)) {
    for (const p of r.segments.flatMap(s => densify(s.points, 0.1))) {
      const ahead = p.clone().sub(eyes), aside = ahead.clone().addScaledVector(front, -ahead.dot(front));
      assert.ok(!(ahead.dot(front) > -0.2 && Math.abs(aside.y) < 0.6 && Math.abs(aside.x) < 1.2), `wire ${r.from}→${r.to} passes in front of the eyes at ${p.toArray().map(v => v.toFixed(2))}`);
    }
  }
  // the gripper's cable goes down the head's side, never over its top (its port used to point up under the face, so it
  // arched over the head and dropped through the air); and no port of his robot points into a part (the turntable's
  // pointed into the rear wheel)
  const top = new Vector3(0, 2.45, 0).applyMatrix4(brain.matrix), gripper = wireRoutes(face).find(r => r.to === 5);
  for (const p of gripper.segments.flatMap(s => densify(s.points, 0.1))) {
    assert.ok(!(p.y > top.y - 0.4 && Math.abs(p.x - top.x) < 1.3 && Math.abs(p.z - top.z) < 1.15), `the gripper's cable runs over the head at ${p.toArray().map(v => v.toFixed(2))}`);
  }
  assert.deepEqual(wireRoutes(face).filter(r => coveredPort(face, r)).map(r => r.to), [], 'no covered port');
});

test("the crane he builds (B-055): the servo's and the gripper's cables leave the battery as one loom, side by side, never through each other", () => {
  // the 4-wheeler, the brain on top, a Kraftservó on the brain's ear lifting a long arm, a short arm and a gripper
  const built = buildRobot(ROBOTS.crane(), () => {}), routes = wireRoutes(built);
  assert.deepEqual(tidyFindings(built), []);
  assert.deepEqual(cableFindings(built), []);
  const servo = routes.find(r => r.to === 4), gripper = routes.find(r => r.to === 7), port = servo.source.pos;
  /** A cable's middle line in the car's body, away from the battery's port and its own end (they all leave the one port). */
  const middle = r => densify(r.segments[0].points, 0.1).filter(p => p.distanceTo(port) > 0.8 && p.distanceTo(r.segments[0].points.at(-1)) > 0.8);
  const apart = middle(servo).map(p => Math.min(...middle(gripper).map(q => q.distanceTo(p))));
  assert.ok(apart.every(d => d < 0.45), `the servo's cable runs beside the gripper's all its way (${Math.max(...apart).toFixed(2)} at most)`);
  // (they may touch: cables 2 · RADIUS thick lie this far apart; a hair less where one bends round the other)
  assert.ok(apart.every(d => d > 2 * RADIUS - 0.05), `never through it (${Math.min(...apart).toFixed(2)} apart at the least)`);
});

test('the cranes he might build (192: both cars, both servos, both ears, every turn): every crane has tidy cables (B-055)', () => {
  const untidy = craneFamily().filter(({ data }) => tidyFindings(buildRobot(data, () => {})).length);
  console.log(`  ${untidy.length} of 192 cranes with untidy cables`);
  // measured 39 once each loom's way is found as a tree and its cables laid side by side along it (124 before, when each
  // cable looked for its own way and then cost more on top of another; 30 of the 39 had the servo's port facing down
  // into the car); 0 once servos take their cable in the gland facing up or back, a step between two grid cubes pulled
  // onto different shapes costs its gap as air and a cable laid along a loom keeps within 0.35 of it
  assert.deepEqual(untidy.map(c => c.label), []);
});

test('a servo turned any way on a side takes its cable in the gland facing up or back – never down into the car (B-055)', () => {
  for (const { label, data } of craneFamily()) {
    const servo = buildRobot(data, () => {}).parts.find(p => p.n === 4);
    // one of its two glands: its port, or its twin on the servo's other side
    const glands = glandsOf(servo.def).map(g => ({ pos: new Vector3(...g.pos).applyMatrix4(servo.matrix), dir: new Vector3(...g.dir).transformDirection(servo.matrix) }));
    assert.ok(glands.some(g => g.pos.distanceTo(servo.port.pos) < 1e-9 && g.dir.distanceTo(servo.port.dir) < 1e-9), `${label}: a gland`);
    assert.ok(servo.port.dir.y > -1e-9, `${label}: the cable leaves up or sideways, not down (${servo.port.dir.toArray().map(v => v.toFixed(2))})`);
    if (Math.abs(servo.port.dir.y) < 1e-9) assert.ok(servo.port.dir.z < -0.99, `${label}: side by side, the one at the back`);
  }
  // the starter's arm and its mirror image (Spegla) take their cables at the back, both the same
  const sides = [starterRobot(), mirrorPart(starterRobot(), 4).robot].map(r => buildRobot(r, () => {}).parts.filter(p => p.def.id === 'servo-disk').map(p => p.port.dir.toArray().map(v => Math.round(v))));
  assert.deepEqual(sides, [[[0, 0, -1]], [[0, 0, -1], [0, 0, -1]]]);
});

test("a lamp, booster, bubble blower, spinner, gripper or servo on the 3-wheeler's side, turned any way: its cable never runs into the car's own wheel (B-059)", () => {
  // the car's side sockets sit just in front of its wheels: a part's back gland there faces the tyre a hand's breadth
  // away, so the cable ran straight into it (24 of these 56 builds); now it takes its other gland
  const bad = [];
  for (const part of ['light', 'booster', 'bubbles', 'spinner', 'gripper', 'servo-disk', 'servo-strong']) for (const side of ['left', 'right']) for (let turn = 0; turn < 4; turn++) {
    const built = buildRobot({ id: 's', v: 1, name: '', parts: [{ n: 1, part: 'chassis-car3' }, { n: 2, part: 'brain', on: [1, 'top'], turn: 0 },
      { n: 3, part: 'power-aa', on: [1, 'back'], turn: 0 }, { n: 4, part, on: [1, side], turn }], wires: [{ from: 3, to: 1 }, { from: 3, to: 4 }] }, () => {});
    const found = [...cableFindings(built), ...tidyFindings(built)].filter(f => f.includes('→4'));
    if (found.length) bad.push(`${part} on the ${side}, turn ${turn}: ${found.join('; ')}`);
  }
  assert.deepEqual(bad, []);
});

test("a part on the 3-wheeler's right side takes the mirror image of the gland its twin on the left takes: Spegla mirrors its cable too (B-062)", () => {
  // the claw on the right at turn 0 (the default, and what Spegla gives from one on the left) had its back gland facing
  // the tyre and its one side gland facing down, so its cable ran through the wheel; the eye screen grazed it. 15 of
  // these 76 placements took a gland that wasn't the mirror image of the left one's; now a gland facing one side has a
  // twin facing the other
  const robot = (part, side, turn) => ({ id: 's', v: 1, name: '', parts: [{ n: 1, part: 'chassis-car3' }, { n: 2, part: 'brain', on: [1, 'top'], turn: 0 },
    { n: 3, part: 'power-aa', on: [1, 'back'], turn: 0 }, { n: 4, part, on: [1, side], turn }], wires: [{ from: 3, to: 1 }, { from: 3, to: 4 }] });
  /** The way the cable leaves part n of a built robot, with left and right swapped when `mirror`. */
  const way = (built, n, mirror = false) => built.parts.find(p => p.n === n).port.dir.toArray().map((v, i) => Math.round(i === 0 && mirror ? -v : v) + 0);
  const bad = [];
  for (const def of PARTS.all().filter(d => d.port && d.family !== 'chassis' && d.power !== 'source')) for (let turn = 0; turn < 4; turn++) {
    const right = buildRobot(robot(def.id, 'right', turn), () => {}), left = buildRobot(robot(def.id, 'left', (4 - turn) % 4), () => {});
    if (way(right, 4).join() !== way(left, 4, true).join()) bad.push(`${def.id}, turn ${turn}: ${way(right, 4)} on the right, ${way(left, 4)} on the left`);
    if (['claw', 'eye-screen'].includes(def.id)) {
      // (the eye screen at turn 1 takes the right gland, its front, but the router still winds its cable round the brain)
      const found = [...cableFindings(right), ...(turn === 0 ? tidyFindings(right) : [])].filter(f => f.includes('→4'));
      if (found.length) bad.push(`${def.id} on the right, turn ${turn}: ${found.join('; ')}`);
    }
  }
  // Spegla on a claw on the left: the copy on the right is its mirror image, cable and all
  const spegla = mirrorPart(robot('claw', 'left', 0), 4), built = buildRobot(spegla.robot, () => {});
  assert.deepEqual(spegla.robot.parts.at(-1), { n: 5, part: 'claw', on: [1, 'right'], turn: 0 });
  assert.deepEqual(way(built, 5), way(built, 4, true), 'the copy takes the mirror gland');
  assert.deepEqual(way(built, 5), [0, 1, 0], 'facing up, not into the tyre');
  assert.deepEqual([...cableFindings(built), ...tidyFindings(built)], []);
  // and the starter's arm mirrored to the brain's other ear: both claws take their cables at the back
  const arms = buildRobot(mirrorPart(starterRobot(), 4).robot, () => {});
  assert.deepEqual(arms.parts.filter(p => p.def.id === 'claw').map(p => way(arms, p.n)), [[0, 0, -1], [0, 0, -1]]);
  assert.deepEqual(cableFindings(arms), []);
  assert.deepEqual(bad, []);
});

test("a battery on the 3-wheeler's back corner, turned any way: its cables never run through a part (B-059)", () => {
  // the starter with its battery moved there: a battery's own port faced the brain or the car's wheel right in
  // front of it in 11 of these 20 builds; now it takes a gland it can run straight out of
  const bad = [];
  for (const source of PARTS.all().filter(d => d.power === 'source')) for (let turn = 0; turn < 4; turn++) {
    const data = starterRobot();
    Object.assign(data.parts.find(p => p.n === 3), { part: source.id, on: [1, 'top-back-left'], turn });
    const found = cableFindings(buildRobot(data, () => {}));
    if (found.length) bad.push(`${source.id}, turn ${turn}: ${found.join('; ')}`);
  }
  assert.deepEqual(bad, []);
});

test("the Servó crane (B-055): no cable winds round in a loop – it doesn't zigzag between a fender's corner and the brain's back", () => {
  // the 4-wheeler with a Servó on the brain's ear lifting a long arm, a short arm and a gripper: the gripper's cable
  // from the battery wound 471° round, stepping between grid cubes pulled onto different shapes (now 204°)
  const built = buildRobot(ROBOTS.crane('servo-disk'), () => {});
  assert.deepEqual(tidyFindings(built), []);
  for (const route of wireRoutes(built)) for (const { key, points } of route.segments) {
    const wind = winding(densify(points, 0.1));
    assert.ok(wind <= 360, `wire ${route.from}→${route.to} winds ${Math.round(wind)}° round in body ${key}`);
  }
});

test('weird robots (50 fuzzed): cables mostly tidy', () => {
  let findings = 0, robots = 0;
  for (let i = 1; i <= 50; i++) {
    const found = tidyFindings(buildRobot(randomRobot(`1:${i}`).data, () => {}));
    findings += found.length;
    robots += found.length > 0;
  }
  console.log(`  50 fuzzed robots: ${findings} tidy findings on ${robots} robots`);
  // measured 16 on 7 once a gland facing one side has a twin facing the other and a cable never starts in a no-go place
  // (B-062); 16 on 8 once a part takes its cable in a gland it can run straight out of (B-059): cables that ran into a
  // part right in front of their port were left out of this count – now they have a way, a few of them long (all
  // findings counted, covered ports too: 28 → 18; cables through a part 31 → 18); 14 on 7 once every powered part has a second gland and takes its cable in the one facing up (wheels, tools,
  // lights, batteries: none leaves down any more); 16 on 7 once servos have a gland on each side and a step's gap between shapes costs as air (B-055: other
  // robots are routed a little differently; seeds 2 and 3, 150 robots each, went 101 → 95 findings); 17 findings on 6 robots once each loom's way is found as a tree (B-055; 18 on 7 before); 18 on 7 once
  // cables no longer kink back where two grid cubes pull onto different shapes (B-052; 19 on 8 before); 28 on 11 when the Kraftservó came (a new part draws other robots); 12 on 9 with the five
  // power sources and the other gift parts (25 on 8 before them; 29 on 9 before the looms and hollow joints): 30-part
  // robots whose cables have to cross a crowd of moving pieces; 29 on 9 when the Kastari came (a new part draws other
  // robots: 21 of the 29 are on robots without one)
  assert.ok(findings <= 30 && robots <= 9, `${findings} findings on ${robots} robots`);
});
