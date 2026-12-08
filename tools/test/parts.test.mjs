/* Unit tests for the real part catalogue (src/parts/index.js) and the starter robot (src/parts/starter.js).
   The part validator (tools/validate.mjs) checks every part: fit, size, sockets, ports, colliders, motion. Here on top:
   names and power fields, the triangle budget, which way a cable leaves a part turned any way on any socket, and the
   starter robot built, resting, driving, moving its arm, and standing still without power. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3, Quaternion, Euler } from 'three/webgpu';
import { PARTS } from '../../src/parts/index.js';
import { partProblems, glandsOf } from '../../src/parts/registry.js';
import { buildRobot } from '../../src/parts/build.js';
import { leadBlocked } from '../../src/parts/wires.js';
import { lookOf } from '../../src/gfx/paint.js';
import { STRIPES } from '../../src/parts/robot.js';
import { starterRobot } from '../../src/parts/starter.js';
import { createWorld, STEP } from '../../src/sim/world.js';
import { addRobot } from '../../src/sim/robot.js';
import { T } from '../../src/text/is.js';
import { fitFindings, socketFindings, portFindings, colliderFindings, motionFindings, driveFindings, wireFindings, cableFindings } from '../validate.mjs';

// every stripe pattern, on ruby and dark steel
const STRIPED = STRIPES.map(pattern => ({ main: 'ruby', metal: 'gunmetal', stripe: { pattern, color: 'amber' } }));
const parts = PARTS.all();

/** How many triangles an object draws (instanced meshes count every copy). */
function triangles(obj) {
  let n = 0;
  obj.traverse(m => {
    if (!m.isMesh) return;
    const g = m.geometry;
    n += ((g.index ? g.index.count : g.attributes.position.count) / 3) * (m.isInstancedMesh ? m.count : 1);
  });
  return n;
}

test('every part follows the part standard and has an Icelandic name', () => {
  assert.deepEqual(parts.map(p => p.id), ['chassis-car3', 'chassis-car4', 'chassis-draw', 'chassis-plate', 'chassis-box', 'brain', 'brain-super', 'power-aa', 'power-pack', 'power-lightning', 'power-burst', 'power-solar',
    'servo-disk', 'servo-strong', 'mover-wheel', 'mover-wheel-big', 'mover-wheel-monster', 'mover-wheel-free', 'mover-caster', 'mover-feet', 'booster', 'arm-short', 'claw', 'arm-long',
    'arm-tentacle', 'turntable', 'gripper', 'scoop', 'flipper', 'spinner', 'mower', 'lifter-fork', 'ballast', 'armour-wedge', 'thrower', 'pen-arm', 'light-bar', 'bubbles', 'light', 'horn', 'antenna', 'flag', 'eye-screen',
    'shoulder-spikes', 'plate-riveted', 'cape', 'cape-short', 'mask-band', 'mask-hood', 'mask-visor']);
  for (const def of parts) {
    assert.deepEqual(partProblems(def), [], def.id);
    assert.ok(T.parts[def.id], `${def.id} has a name in is.js`);
    if (def.power !== 'none') {
      for (const k of ['port', 'portDir', 'sparkPoint', 'smokePoint']) assert.equal(def[k]?.length, 3, `${def.id} has a ${k}`);
    }
  }
});
/** The words of a line, without dashes and stops: 'Nær langt – en lyftir minna.' → 5 words. @param {string} line */
const words = line => line.split(/\s+/).filter(w => /\p{L}/u.test(w));

test('every part says in its own words what it is for (the info card), in at most 7 words; so does every how-to line', () => {
  const seen = new Set();
  for (const def of parts) {
    const line = T.partDoes[def.id];
    assert.ok(line, `${def.id} has its own partDoes line in is.js`);
    assert.ok(words(line).length <= 7, `${def.id}: "${line}" is ${words(line).length} words`);
    assert.ok(!seen.has(line), `${def.id}: "${line}" is another part's line too`);
    seen.add(line);
  }
  assert.deepEqual(Object.keys(T.partDoes).filter(id => !PARTS.get(id)), [], 'no line for a part that does not exist');
  for (const [id, line] of Object.entries(T.partHow)) {
    assert.ok(PARTS.get(id) && words(line).length <= 7, `${id}: "${line}"`);
  }
});

test('every part builds within its triangle budget, with a child for each moving piece, striped or not', () => {
  for (const def of parts) {
    for (const paint of [def.paint, ...STRIPED]) {
      const g = def.build(lookOf({ ...def.paint, ...paint }));
      const budget = ['chassis', 'brain'].includes(def.family) ? 4000 : 2000;
      assert.ok(triangles(g) <= budget, `${def.id} ${paint.stripe?.pattern ?? 'plain'}: ${triangles(g)} triangles (budget ${budget})`);
      for (const name of Object.keys(def.links)) assert.ok(g.getObjectByName(name), `${def.id}: a child named ${name}`);
    }
  }
});

test('every part passes the part validator: fit, size, sockets, ports, colliders, motion', async () => {
  for (const def of parts) {
    assert.deepEqual([...fitFindings(def), ...socketFindings(def), ...portFindings(def), ...colliderFindings(def), ...await motionFindings(def)], [], def.id);
  }
});

test('every part with a power port, turned any way on any side, takes its cable in a gland that never faces down', () => {
  // a socket facing each way (the plate's top, bottom, front, back, left and right) and a servo's horn (on its disk)
  const hosts = [['chassis-plate', ['top', 'bottom-front', 'front', 'back', 'left', 'right']], ['servo-disk', ['horn']]];
  // a chassis is a robot's body: it has its port on its top and only ever hangs upside down in a weird build
  for (const def of parts.filter(d => d.port && d.family !== 'chassis')) {
    const glands = glandsOf(def);
    for (const [host, sockets] of hosts) for (const socket of sockets) for (const turn of [0, 1, 2, 3]) {
      const robot = { id: 'p', v: 1, name: '', parts: [{ n: 1, part: host }, { n: 2, part: def.id, on: [1, socket], turn }], wires: [] };
      const built = buildRobot(robot, () => {}), placed = built.parts.find(p => p.n === 2), where = `${def.id} on ${host} ${socket}, turn ${turn}`;
      const ways = glands.map(g => new Vector3(...g.dir).transformDirection(placed.matrix));
      const open = glands.map((g, i) => !leadBlocked(built, { pos: new Vector3(...g.pos).applyMatrix4(placed.matrix), dir: ways[i] }));
      const at = glands.findIndex((g, i) => new Vector3(...g.pos).applyMatrix4(placed.matrix).distanceTo(placed.port.pos) < 1e-9 && ways[i].distanceTo(placed.port.dir) < 1e-9);
      assert.ok(at >= 0, `${where}: its cable plugs into one of its glands`);
      assert.ok(placed.port.dir.y > -1e-9, `${where}: the cable leaves down (${placed.port.dir.toArray().map(v => v.toFixed(2))})`);
      assert.ok(ways.every((w, i) => !open[i] || w.y < placed.port.dir.y + 1e-9), `${where}: a gland its plug fits in, facing further up, is left empty`);
    }
  }
});

test('the starter robot builds with nothing reported', () => {
  const list = [];
  const built = buildRobot(starterRobot(), (code, detail) => list.push(`${code} ${detail}`));
  assert.deepEqual(list, []);
  assert.equal(built.robot.parts.length, 6);
  assert.deepEqual(built.robot.wires, [{ from: 3, to: 1 }, { from: 3, to: 4 }, { from: 3, to: 6 }]);
  assert.deepEqual(built.bodies.map(b => b.key), ['main', '1:wheelL', '1:wheelR', '4:disk', '6:fingerL', '6:fingerR']);
});

/** The starter robot in a fresh world on a floor, settled on its wheels for 1 s. */
async function starter() {
  const w = await createWorld();
  w.addFloor(200, 200);
  const built = buildRobot(starterRobot(), () => {});
  const bot = addRobot(w, built, { pos: [0, 0.05, 0] });
  for (let i = 0; i < 1 / STEP; i++) { w.step(); bot.remember(); }
  return { w, bot, built };
}

/** Run `seconds` of physics. */
function run({ w, bot }, seconds) {
  for (let i = 0; i < seconds / STEP; i++) { w.step(); bot.remember(); }
}

/** Where the main body is and which way it faces (yaw, radians; 0 = forward along +Z). */
function pose(bot) {
  const p = bot.main.translation(), r = bot.main.rotation(), q = new Quaternion(r.x, r.y, r.z, r.w);
  return { p, yaw: new Euler().setFromQuaternion(q, 'YXZ').y, up: new Vector3(0, 1, 0).applyQuaternion(q).y };
}

/** How far a moving piece is turned against the body it hangs on, about its joint axis (radians, from the drawn nodes). */
function jointAngle({ bot, built }, key) {
  bot.sync(1);
  const b = built.bodies.find(x => x.key === key), parent = built.bodies.find(x => x.key === b.parent);
  const rel = parent.node.quaternion.clone().invert().multiply(b.node.quaternion);
  return 2 * Math.atan2(new Vector3(rel.x, rel.y, rel.z).dot(b.joint.axis), rel.w);
}

test('the starter robot rests on its wheels', async () => {
  const s = await starter();
  const { p, up } = pose(s.bot);
  assert.ok(up > 0.99, `stands upright (up ${up.toFixed(3)})`);
  assert.ok(Math.abs(p.y) < 0.05, `on its wheels and caster (height ${p.y.toFixed(3)})`);
  run(s, 1);
  const still = pose(s.bot).p;
  assert.ok(Math.hypot(still.x - p.x, still.z - p.z) < 0.05, 'and stays put');
  s.w.dispose();
});

test('the starter robot drives straight, turns both ways, and its wires make sense and run outside its body', async () => {
  assert.deepEqual(await driveFindings(starterRobot()), []);
  assert.deepEqual(wireFindings(starterRobot(), PARTS.get), []);
  assert.deepEqual(cableFindings(buildRobot(starterRobot(), () => {})), []);
});

test("the starter robot's servo turns to its angle and the claw opens and closes", async () => {
  const s = await starter();
  for (const want of [-0.8, 0.4]) {                       // up, and down (further down the claw would touch the floor)
    s.bot.aim('4:disk', want);
    run(s, 1);
    const got = jointAngle(s, '4:disk');
    console.log(`  servo aimed ${want}, reached ${got.toFixed(3)} rad`);
    assert.ok(Math.abs(got - want) < 0.05, `the servo turns to ${want} rad (${got.toFixed(3)})`);
  }
  for (const want of [0.6, -0.1]) {
    for (const f of ['6:fingerL', '6:fingerR']) s.bot.aim(f, want);
    run(s, 0.5);
    for (const f of ['6:fingerL', '6:fingerR']) {
      const got = jointAngle(s, f);
      assert.ok(Math.abs(got - want) < 0.02, `${f} turns to ${want} rad and hangs there, not lower (${got.toFixed(3)})`);
    }
  }
  assert.ok(pose(s.bot).up > 0.95 && !s.bot.isWild(), 'the robot stays on its wheels');
  s.w.dispose();
});

test('a servo told to jump swings a long arm, but has not the strength to whip it round', async () => {
  // a car with a chain of four short arms and servos sticking out of its front, swung from limit to limit at once
  const parts = [{ n: 1, part: 'chassis-car3' }, { n: 2, part: 'servo-disk', on: [1, 'front'], turn: 0 }];
  for (let n = 3; n < 11; n += 2) parts.push({ n, part: 'arm-short', on: [n - 1, n === 3 ? 'horn' : 'end'], turn: 0 }, { n: n + 1, part: 'servo-disk', on: [n, 'end'], turn: 0 });
  const w = await createWorld();
  w.addFloor(200, 200);
  const built = buildRobot({ id: 'whip', parts, wires: [] }, () => {});
  const bot = addRobot(w, built, { pos: [0, 0.05, 0] });
  let fastest = 0;
  for (const angle of [0, 1.5, -1.5, 1.5]) {
    bot.aim('2:disk', angle);
    for (let i = 0; i < 1 / STEP; i++) {
      w.step();
      for (const b of built.bodies) fastest = Math.max(fastest, Math.hypot(...Object.values(bot.body(b.key).linvel())));
    }
  }
  console.log(`  the arm's fastest piece: ${fastest.toFixed(1)} units/s`);
  assert.ok(fastest < 70, `no piece is whipped faster than 70 units/s (${fastest.toFixed(1)}; without a strength limit about 140)`);
  assert.ok(!bot.isWild());
  w.dispose();
});

test('without power the wheels hold still and the servo ignores its orders; with power they work again', async () => {
  const s = await starter();
  const start = pose(s.bot).p;
  s.bot.power(new Map([[6, 1]]));                              // only the claw has power: no wheels, no servo
  s.bot.drive(1, 0);
  s.bot.aim('4:disk', 0.8);
  run(s, 1);
  assert.ok(Math.hypot(pose(s.bot).p.x - start.x, pose(s.bot).p.z - start.z) < 0.1, 'the robot stays put');
  assert.ok(s.bot.wheelSpeed() < 0.02, `the wheels stand still (${s.bot.wheelSpeed().toFixed(3)})`);
  assert.ok(Math.abs(jointAngle(s, '4:disk')) < 0.05, 'the arm stays up');
  s.bot.power(null);
  s.bot.drive(1, 0);
  run(s, 1);
  assert.ok(s.bot.wheelSpeed() > 0.5, `with power the wheels turn (${s.bot.wheelSpeed().toFixed(2)} of top speed)`);
  assert.ok(pose(s.bot).p.z - start.z > 6, `and the robot drives (${(pose(s.bot).p.z - start.z).toFixed(1)} units in 1 s)`);
  s.w.dispose();
});
