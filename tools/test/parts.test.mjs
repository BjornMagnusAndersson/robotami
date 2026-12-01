/* Unit tests for the real part catalogue (src/parts/index.js) and the starter robot (src/parts/starter.js):
   every part follows the part standard (PARTS.md), builds within its budget and size, has its sockets on its
   surface, colliders that match its look, and the starter robot drives, turns and moves its arm in physics. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3, Quaternion, Euler, Matrix4, Raycaster } from 'three/webgpu';
import { PARTS } from '../../src/parts/index.js';
import { partProblems } from '../../src/parts/registry.js';
import { buildRobot, lookOf } from '../../src/parts/build.js';
import { starterRobot } from '../../src/parts/starter.js';
import { createWorld, STEP } from '../../src/sim/world.js';
import { addRobot } from '../../src/sim/robot.js';
import { T } from '../../src/text/is.js';

const TOL = 0.05;                                     // how close "on the surface" and "inside the size" must be
const COLLIDER_TOL = 0.3;                             // how closely the colliders must follow the look, per side
const STRIPED = { main: 'ruby', metal: 'gunmetal', stripe: { pattern: 'racing', color: 'amber' } };
const parts = PARTS.all();

/** Build a part on its own with a paint (default: its own), at rest, with world matrices up to date. */
function build(def, paint = def.paint) {
  const g = def.build(lookOf({ ...def.paint, ...paint }));
  g.updateMatrixWorld(true);
  return g;
}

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

/** The box (in the part's units) around all of a part's collider shapes, its moving pieces' too. */
function colliderBox(def) {
  const box = new Box3();
  const shapes = [...def.collider.map(s => [s, [0, 0, 0]]), ...Object.values(def.links).flatMap(l => l.collider.map(s => [s, l.pos]))];
  for (const [s, at] of shapes) {
    const half = s.type === 'box' ? new Vector3(...s.size).multiplyScalar(0.5)
      : s.type === 'ball' ? new Vector3(s.r, s.r, s.r)
        : new Vector3(s.r, s.h / 2 + (s.type === 'capsule' ? s.r : 0), s.r);
    const m = new Matrix4().compose(new Vector3(...(s.pos || [0, 0, 0])).add(new Vector3(...at)),
      new Quaternion().setFromEuler(new Euler(...(s.rot || [0, 0, 0]))), new Vector3(1, 1, 1));
    box.union(new Box3(half.clone().negate(), half).applyMatrix4(m));
  }
  return box;
}

/** Print a box short, for messages. */
const show = b => `[${b.min.toArray().map(v => v.toFixed(2))}] – [${b.max.toArray().map(v => v.toFixed(2))}]`;

test('every part follows the part standard and has an Icelandic name', () => {
  assert.deepEqual(parts.map(p => p.id), ['chassis-car3', 'brain', 'power-aa', 'servo-disk', 'arm-short', 'claw']);
  for (const def of parts) {
    assert.deepEqual(partProblems(def), [], def.id);
    assert.ok(T.parts[def.id], `${def.id} has a name in is.js`);
    if (def.power !== 'none') {
      for (const k of ['port', 'sparkPoint', 'smokePoint']) assert.equal(def[k]?.length, 3, `${def.id} has a ${k}`);
    }
    if (def.power === 'source') assert.ok(def.capacity > 0 && def.energy > 0, `${def.id} says its capacity and energy`);
  }
});

test('every part builds within its triangle budget, inside its size, standing on its origin', () => {
  for (const def of parts) {
    for (const paint of [def.paint, STRIPED]) {
      const g = build(def, paint);
      const budget = ['chassis', 'brain'].includes(def.family) ? 4000 : 2000;
      const tris = triangles(g);
      assert.ok(tris <= budget, `${def.id}: ${tris} triangles (budget ${budget})`);
      for (const name of Object.keys(def.links)) assert.ok(g.getObjectByName(name), `${def.id}: a child named ${name}`);
      const box = new Box3().setFromObject(g, true), [w, h, d] = def.size;
      const size = new Box3(new Vector3(-w / 2, 0, -d / 2), new Vector3(w / 2, h, d / 2)).expandByScalar(TOL);
      assert.ok(size.containsBox(box), `${def.id}: the look ${show(box)} fits in its size ${show(size)}`);
      assert.ok(Math.abs(box.min.y) <= TOL, `${def.id}: reaches down to its origin (lowest point ${box.min.y.toFixed(3)})`);
    }
  }
});

test('every socket lies on the surface and faces outward', () => {
  for (const def of parts) {
    const g = build(def), ray = new Raycaster();
    for (const s of def.sockets) {
      const pos = new Vector3(...s.pos), normal = new Vector3(...s.normal);
      ray.set(pos.clone().addScaledVector(normal, 0.1), normal.clone().negate());
      const hit = ray.intersectObject(g, true)[0];
      assert.ok(hit && Math.abs(hit.distance - 0.1) <= TOL, `${def.id}.${s.id}: on the surface (${hit ? (0.1 - hit.distance).toFixed(3) : 'no surface'})`);
      ray.set(pos.clone().addScaledVector(normal, 0.01), normal);
      assert.equal(ray.intersectObject(g, true).length, 0, `${def.id}.${s.id}: nothing of the part in front of it`);
    }
  }
});

test("every part's colliders follow its look", () => {
  for (const def of parts) {
    const look = new Box3().setFromObject(build(def), true), body = colliderBox(def);
    const off = Math.max(...['x', 'y', 'z'].flatMap(k => [Math.abs(look.min[k] - body.min[k]), Math.abs(look.max[k] - body.max[k])]));
    assert.ok(off <= COLLIDER_TOL, `${def.id}: colliders ${show(body)} vs look ${show(look)}`);
  }
});

test('the starter robot builds with nothing reported', () => {
  const list = [];
  const built = buildRobot(starterRobot(), (code, detail) => list.push(`${code} ${detail}`));
  assert.deepEqual(list, []);
  assert.equal(built.robot.parts.length, 6);
  assert.deepEqual(built.robot.wires, [{ from: 3, to: 1 }]);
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

test('the starter robot drives forward straight, and turns on the spot both ways', async () => {
  const ahead = await starter();
  ahead.bot.drive(1, 0);
  run(ahead, 2);
  const a = pose(ahead.bot);
  console.log(`  drove ${a.p.z.toFixed(1)} units in 2 s, sideways ${a.p.x.toFixed(2)}, yaw ${a.yaw.toFixed(3)} rad`);
  assert.ok(a.p.z >= 15, `drives ≥ 15 units forward in 2 s (went ${a.p.z.toFixed(1)})`);
  assert.ok(Math.abs(a.yaw) <= 0.15 && Math.abs(a.p.x) < 1, `straight (yaw ${a.yaw.toFixed(3)}, sideways ${a.p.x.toFixed(2)})`);
  assert.ok(a.up > 0.95 && !ahead.bot.isWild(), 'and stays on its wheels');
  ahead.w.dispose();
  for (const turn of [1, -1]) {
    const s = await starter();
    s.bot.drive(0, turn);
    run(s, 1);
    const t = pose(s.bot);
    console.log(`  turn ${turn}: yaw ${t.yaw.toFixed(2)} rad, moved ${Math.hypot(t.p.x, t.p.z).toFixed(2)}`);
    assert.ok(turn * t.yaw > 0.5, `turns ${turn > 0 ? 'left' : 'right'} (yaw ${t.yaw.toFixed(2)})`);
    assert.ok(Math.hypot(t.p.x, t.p.z) < 2, 'on the spot');
    assert.ok(t.up > 0.95 && !s.bot.isWild(), 'and stays on its wheels');
    s.w.dispose();
  }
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
      assert.ok(Math.abs(got - want) < 0.05, `${f} turns to ${want} rad (${got.toFixed(3)})`);
    }
  }
  assert.ok(pose(s.bot).up > 0.95 && !s.bot.isWild(), 'the robot stays on its wheels');
  s.w.dispose();
});
