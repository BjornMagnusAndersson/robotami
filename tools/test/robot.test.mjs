/* Unit tests for robots: the saved data format (src/parts/robot.js), building (src/parts/build.js) and driving in
   physics (src/sim/robot.js). Uses small test parts registered here, so it doesn't depend on the real catalogue. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, Mesh, BoxGeometry, Vector3, Quaternion, Euler, Matrix4 } from 'three/webgpu';
import { PARTS, partProblems } from '../../src/parts/registry.js';
import { cleanRobot, placeParts, portAt, MAX_PARTS } from '../../src/parts/robot.js';
import { buildRobot } from '../../src/parts/build.js';
import { createWorld, STEP } from '../../src/sim/world.js';
import { addRobot, reachBelow } from '../../src/sim/robot.js';
import { upgrade } from '../../src/core/save.js';

const QUARTER = Math.PI / 2;
const PAINT = { main: 'emerald', metal: 'steel', stripe: null };

/** A plain box mesh (looks don't matter here). */
const box = (w, h, d) => new Mesh(new BoxGeometry(w, h, d));

/** A wheel link: a tyre-sized cylinder spinning about X, at pos. */
const wheel = pos => ({ pos, axis: [1, 0, 0], joint: 'motor', mass: 0.5, collider: [{ type: 'cylinder', r: 1, h: 0.85, rot: [0, 0, QUARTER] }] });

PARTS.add({
  id: 'test-car', family: 'chassis', power: 'motor', draw: 2, mass: 3, size: [5.2, 2, 4.2], paint: PAINT,
  sockets: [{ id: 'top', pos: [0, 1.5, 0], normal: [0, 1, 0], size: 'l' }, { id: 'front', pos: [0, 1.05, 2], normal: [0, 0, 1], size: 'm' }],
  collider: [{ type: 'box', size: [3.4, 0.9, 4], pos: [0, 1.05, 0] }, { type: 'ball', r: 0.42, pos: [0, 0.42, 1.55], friction: 0.05 }],
  links: { wheelL: wheel([2.15, 1, -0.8]), wheelR: wheel([-2.15, 1, -0.8]) },
  /** The test car: a box body and two named wheel groups. */
  build() {
    const g = new Group();
    g.add(box(3.4, 0.9, 4));
    for (const [name, x] of [['wheelL', 2.15], ['wheelR', -2.15]]) {
      const w = new Group(); w.name = name; w.position.set(x, 1, -0.8); w.add(box(0.85, 2, 2)); g.add(w);
    }
    return g;
  },
});
PARTS.add({
  id: 'test-servo', family: 'mover', power: 'servo', draw: 1, mass: 0.3, size: [1, 1, 1], paint: PAINT,
  sockets: [{ id: 'disk', pos: [0, 0.8, 0], normal: [0, 1, 0], size: 's', link: 'disk' }],
  collider: [{ type: 'box', size: [1, 0.5, 1], pos: [0, 0.25, 0] }],
  links: { disk: { pos: [0, 0.6, 0], axis: [0, 1, 0], joint: 'servo', mass: 0.1, limits: [-QUARTER, QUARTER], collider: [{ type: 'cylinder', r: 0.5, h: 0.2 }] } },
  /** The test servo: a box with a named disk. */
  build() { const g = new Group(), d = new Group(); d.name = 'disk'; d.position.y = 0.6; g.add(box(1, 0.5, 1), d); return g; },
});
PARTS.add({
  id: 'test-box', family: 'look', power: 'none', mass: 0.2, size: [1, 1, 1], paint: PAINT,
  sockets: [], collider: [{ type: 'box', size: [1, 1, 1], pos: [0, 0.5, 0] }],
  /** The test box. */
  build: () => box(1, 1, 1),
});
PARTS.add({
  id: 'test-battery', family: 'power', power: 'source', capacity: 5, energy: 8, mass: 0.4, size: [1, 1, 1], paint: PAINT,
  sockets: [], collider: [{ type: 'box', size: [1, 1, 1], pos: [0, 0.5, 0] }],
  /** A battery whose build() throws, to test RA-D01. */
  build() { throw new Error('broken on purpose'); },
});

/** A list of reports instead of RA.report, so tests can look at what was logged. */
function reports() { const list = []; const report = (code, detail) => list.push(`${code} ${detail}`); return { list, report }; }

/** The test car with a box on top and a battery on the front, wired to the car. */
const car = () => ({ id: 'r1', v: 1, name: 'Bíll', parts: [
  { n: 1, part: 'test-car', paint: PAINT },
  { n: 2, part: 'test-box', on: [1, 'top'], turn: 0, paint: PAINT },
  { n: 3, part: 'test-battery', on: [1, 'front'], turn: 1, paint: PAINT },
], wires: [{ from: 3, to: 1 }] });

test('the test parts follow the part standard, and a bad part is refused', () => {
  for (const p of PARTS.all()) assert.deepEqual(partProblems(p), [], p.id);
  assert.throws(() => PARTS.add({ id: 'Bad Id', family: 'x' }), /lowercase/);
  assert.throws(() => PARTS.add({ ...PARTS.get('test-box'), id: 'no-paint', paint: undefined }), /paint needs/);
  const square = { ...PARTS.get('test-car').links.wheelL, collider: [{ type: 'box', size: [1, 1, 1] }] };
  assert.throws(() => PARTS.add({ ...PARTS.get('test-car'), id: 'square-wheel', links: { wheelL: square } }), /round tyre/);
  const geared = { ...PARTS.get('test-servo').links.disk, speed: 'fast' };     // gearing is a number above 0
  assert.throws(() => PARTS.add({ ...PARTS.get('test-servo'), id: 'geared-servo', links: { disk: geared } }), /gearing/);
  assert.throws(() => PARTS.add({ ...PARTS.get('test-box'), id: 'no-hit', hitZone: { pos: [0, 0, 0] } }), /hitZone/);
  const stuck = { ...PARTS.get('test-car').links.wheelL, strength: 0 };
  assert.throws(() => PARTS.add({ ...PARTS.get('test-car'), id: 'stuck-wheel', links: { wheelL: stuck } }), /gearing/);
  assert.throws(() => PARTS.add({ ...PARTS.get('test-box') }), /already used/);
  // the power model needs these (B-048): a source without its Afl and Orka, a user without its draw, a Styrkur of 4
  assert.throws(() => PARTS.add({ ...PARTS.get('test-battery'), id: 'flat-battery', energy: undefined }), /capacity \(Afl\) and energy/);
  assert.throws(() => PARTS.add({ ...PARTS.get('test-servo'), id: 'free-servo', draw: undefined }), /draw/);
  assert.throws(() => PARTS.add({ ...PARTS.get('test-servo'), id: 'super-servo', level: 4 }), /level/);
  // twin ports are more glands { pos, dir }, each facing another way: without a port, not a list, empty, without a unit
  // way, or facing the port's (or another twin's) own way, they are no help when the port faces down
  const port = { port: [-0.5, 0.25, 0], portDir: [-1, 0, 0] }, right = { pos: [0.5, 0.25, 0], dir: [1, 0, 0] };
  assert.throws(() => PARTS.add({ ...PARTS.get('test-servo'), id: 'twin-only-servo', twinPorts: [right] }), /twinPorts/);
  assert.throws(() => PARTS.add({ ...PARTS.get('test-servo'), ...port, id: 'old-twin-servo', twinPorts: right }), /twinPorts/);
  assert.throws(() => PARTS.add({ ...PARTS.get('test-servo'), ...port, id: 'no-twin-servo', twinPorts: [] }), /twinPorts/);
  assert.throws(() => PARTS.add({ ...PARTS.get('test-servo'), ...port, id: 'long-twin-servo', twinPorts: [{ pos: [0.5, 0.25, 0], dir: [2, 0, 0] }] }), /twinPorts/);
  assert.throws(() => PARTS.add({ ...PARTS.get('test-servo'), ...port, id: 'same-twin-servo', twinPorts: [{ pos: [0, 0.25, -0.5], dir: [-1, 0, 0] }] }), /twinPorts/);
  assert.throws(() => PARTS.add({ ...PARTS.get('test-servo'), ...port, id: 'twin-twins-servo', twinPorts: [right, { ...right, pos: [0.5, 0.4, 0] }] }), /twinPorts/);
});

test('a good robot comes through cleaning unchanged', () => {
  const { list, report } = reports();
  assert.deepEqual(cleanRobot(car(), report), car());
  assert.deepEqual(list, []);
});

test('cleaning drops unknown parts and sockets (RA-S06), their children, double sockets and wrong wires', () => {
  const { list, report } = reports();
  const r = car();
  r.parts.push(
    { n: 4, part: 'gone-part', on: [1, 'top'] },                      // renamed part: dropped
    { n: 5, part: 'test-box', on: [4, 'top'] },                       // its child falls off with it
    { n: 6, part: 'test-box', on: [1, 'nowhere'] },                   // unknown socket: dropped
    { n: 7, part: 'test-box', on: [1, 'top'] },                       // the top socket is taken
    { n: 8, part: 'test-servo', on: [1, 'front'], paint: { main: 'unobtainium' } },  // front taken too
  );
  r.wires.push({ from: 1, to: 3 }, { from: 3, to: 2 }, { from: 3, to: 1 }, { from: 9, to: 1 });
  const clean = cleanRobot(r, report);
  assert.deepEqual(clean.parts.map(p => p.n), [1, 2, 3]);
  assert.deepEqual(clean.wires, [{ from: 3, to: 1 }]);
  assert.deepEqual(list, ['RA-S06 part:gone-part', 'RA-S06 socket:test-car.nowhere']);
});

test('colour keys must really be colours (not names every object has)', () => {
  const { list, report } = reports();
  const r = { id: 'x', parts: [{ n: 1, part: 'test-car', paint: { main: 'constructor', metal: 'toString', stripe: { pattern: 'racing', color: '__proto__' } } }] };
  assert.deepEqual(cleanRobot(r, report).parts[0].paint, { main: 'emerald', metal: 'steel', stripe: { pattern: 'racing', color: 'amber' } });
  assert.equal(list.length, 3);
});

test('stripes with an unknown pattern are left off and reported (RA-S06), like an unknown colour', () => {
  const { list, report } = reports();
  const r = { id: 'x', parts: [{ n: 1, part: 'test-car', paint: { main: 'ruby', metal: 'steel', stripe: { pattern: 'tartan', color: 'amber' } } }] };
  assert.equal(cleanRobot(r, report).parts[0].paint.stripe, null);
  assert.deepEqual(list, ['RA-S06 stripe:tartan']);
  cleanRobot({ id: 'x', parts: [{ n: 1, part: 'test-car', paint: { main: 'ruby', metal: 'steel', stripe: null } }] }, report);
  assert.equal(list.length, 1, 'no stripes at all is not a problem');
});

test('only the first part without a parent can be the root', () => {
  const r = { id: 'x', parts: [{ n: 1, part: 'gone-part' }, { n: 2, part: 'test-car' }, { n: 3, part: 'test-box', on: [2, 'top'] }] };
  assert.deepEqual(cleanRobot(r, () => {}).parts, [], 'an unknown root leaves nothing to build (the save keeps it all)');
});

test('cleaning fixes unknown colours (RA-S06), keeps parents before children, and stops at MAX_PARTS', () => {
  const { list, report } = reports();
  const r = { id: 'x', parts: [{ n: 2, part: 'test-servo', on: [1, 'top'], paint: { main: 'plaid', stripe: { pattern: 'racing', color: 'ruby' } } }, { n: 1, part: 'test-car' }] };
  const clean = cleanRobot(r, report);
  assert.deepEqual(clean.parts.map(p => p.n), [1, 2]);
  assert.deepEqual(clean.parts[1].paint, { main: 'emerald', metal: 'steel', stripe: { pattern: 'racing', color: 'ruby' } });
  assert.deepEqual(list, ['RA-S06 colour:plaid']);
  // a tower of servos, each on the one below, longer than allowed
  const tower = { id: 't', parts: [{ n: 1, part: 'test-car' }, { n: 2, part: 'test-servo', on: [1, 'top'] }] };
  for (let n = 3; n < 40; n++) tower.parts.push({ n, part: 'test-servo', on: [n - 1, 'disk'] });
  assert.equal(cleanRobot(tower, () => {}).parts.length, MAX_PARTS);
});

test('parts are placed on their sockets, turned to face out', () => {
  const { parts, groups } = placeParts(cleanRobot(car(), () => {}));
  const at = n => new Vector3().setFromMatrixPosition(parts.find(p => p.n === n).matrix);
  assert.ok(at(2).distanceTo(new Vector3(0, 1.5, 0)) < 1e-6, 'the box sits on the top socket');
  assert.ok(at(3).distanceTo(new Vector3(0, 1.05, 2)) < 1e-6, 'the battery sits on the front socket');
  const up = new Vector3(0, 1, 0).applyQuaternion(new Quaternion().setFromRotationMatrix(parts[2].matrix));
  assert.ok(up.distanceTo(new Vector3(0, 0, 1)) < 1e-6, "the battery's up points forward, out of the front");
  assert.deepEqual([...groups.keys()], ['main', '1:wheelL', '1:wheelR']);
  assert.ok(new Vector3().setFromMatrixPosition(groups.get('1:wheelL').frame).distanceTo(new Vector3(2.15, 1, -0.8)) < 1e-6);
});

test('a part with two glands takes its cable in one it can run straight out of, facing up the most – never one facing down (B-059)', () => {
  const servo = PARTS.get('test-servo'), twin = { ...servo, port: [-0.5, 0.25, 0], portDir: [-1, 0, 0], twinPorts: [{ pos: [0.5, 0.25, 0], dir: [1, 0, 0] }] };
  /** The way part def's cable leaves it, turned `turn` quarter turns about the forward axis, with the glands facing these ways blocked. */
  const way = (def, turn, ...blocked) => {
    const port = portAt(def, new Matrix4().makeRotationZ((turn * Math.PI) / 2), g => blocked.some(b => g.dir.distanceTo(new Vector3(...b)) < 1e-6));
    return port.dir.toArray().map(v => Math.round(v) + 0);
  };
  assert.deepEqual(way(twin, 1), [0, 1, 0], 'turned on its side: the gland facing up');
  assert.deepEqual(way(twin, 1, [0, 1, 0]), [0, 1, 0], 'facing up but blocked, and the other faces down: still the one facing up');
  assert.deepEqual(way(twin, 0), [-1, 0, 0], 'both level: the port');
  assert.deepEqual(way(twin, 0, [-1, 0, 0]), [1, 0, 0], 'both level, a part right in front of the port: its twin');
  assert.deepEqual(way(twin, 0, [-1, 0, 0], [1, 0, 0]), [-1, 0, 0], 'both blocked: the port, as before');
  assert.deepEqual(way({ ...servo, port: [0, 0.25, -0.5], portDir: [0, 0, -1] }, 0, [0, 0, -1]), [0, 0, -1], 'one gland: that one, blocked or not');
  assert.equal(portAt(servo, new Matrix4(), () => false), null, 'no port: none');
});

test('a servo on a side socket turns its moving disk with it', () => {
  const r = { id: 's', parts: [{ n: 1, part: 'test-car' }, { n: 2, part: 'test-servo', on: [1, 'front'] }, { n: 3, part: 'test-box', on: [2, 'disk'] }] };
  const { parts, groups } = placeParts(cleanRobot(r, () => {}));
  const disk = groups.get('2:disk');
  assert.ok(disk.joint.axis.distanceTo(new Vector3(0, 0, 1)) < 1e-6, 'the disk spins about the forward axis');
  assert.equal(parts.find(p => p.n === 3).group, '2:disk', 'the box rides on the disk');
});

test('building makes one node per rigid group with the right meshes and colliders', () => {
  const { list, report } = reports();
  const built = buildRobot(car(), report);
  assert.deepEqual(built.bodies.map(b => b.key), ['main', '1:wheelL', '1:wheelR']);
  assert.deepEqual(list, ['RA-D01 test-battery'], 'a part whose build throws is logged and left undrawn');
  const [main, wheelL] = built.bodies;
  assert.equal(main.colliders.length, 4, 'car body + caster + box + battery (still has its collider)');
  assert.equal(wheelL.node.children.length, 1, 'the wheel mesh moved into the wheel node');
  const c = wheelL.colliders[0];
  assert.ok(new Vector3().setFromMatrixPosition(c.matrix).length() < 1e-6, 'the wheel collider sits on its axle');
  assert.ok(Math.abs(main.colliders.reduce((m, c) => m + c.mass, 0) - 3.6) < 1e-9, 'masses add up');
});

/** Build the test car in a fresh world on a floor; run `seconds` of physics while driving. */
async function driveCar(seconds, forward, turn) {
  const w = await createWorld();
  w.addFloor(200, 200);
  const bot = addRobot(w, buildRobot(car(), () => {}), { pos: [0, 0.05, 0] });
  for (let i = 0; i < 0.5 / STEP; i++) w.step();                 // settle on the wheels first
  bot.drive(forward, turn);
  for (let i = 0; i < seconds / STEP; i++) { w.step(); bot.remember(); }
  const p = bot.main.translation(), r = bot.main.rotation();
  const yaw = new Euler().setFromQuaternion(new Quaternion(r.x, r.y, r.z, r.w), 'YXZ').y;
  return { w, bot, p, yaw };
}

test('the car drives forward straight, and back', async () => {
  const ahead = await driveCar(2, 1, 0);
  assert.ok(ahead.p.z > 15, `drives ≥ 15 units forward in 2 s (went ${ahead.p.z.toFixed(1)})`);
  assert.ok(Math.abs(ahead.p.x) < 1 && Math.abs(ahead.yaw) < 0.1, `and straight (x ${ahead.p.x.toFixed(2)}, yaw ${ahead.yaw.toFixed(2)})`);
  assert.equal(ahead.bot.isWild(), false);
  ahead.w.dispose();
  const back = await driveCar(2, -1, 0);
  assert.ok(back.p.z < -10, `drives backwards (went ${back.p.z.toFixed(1)})`);
  back.w.dispose();
});

test('the car turns left and right on the spot', async () => {
  const left = await driveCar(1, 0, 1), right = await driveCar(1, 0, -1);
  assert.ok(left.yaw > 0.5, `turn left raises yaw (${left.yaw.toFixed(2)})`);
  assert.ok(right.yaw < -0.5, `turn right lowers yaw (${right.yaw.toFixed(2)})`);
  left.w.dispose(); right.w.dispose();
});

test('a servo turns to its angle, reset puts the robot back', async () => {
  const w = await createWorld();
  w.addFloor(200, 200);
  const r = { id: 's', parts: [{ n: 1, part: 'test-car' }, { n: 2, part: 'test-servo', on: [1, 'top'] }, { n: 3, part: 'test-box', on: [2, 'disk'] }] };
  const built = buildRobot(r, () => {});
  const bot = addRobot(w, built, { pos: [0, 0.05, 0] });
  const node = key => built.bodies.find(b => b.key === key).node;
  /** How far the disk is turned against the car body, in radians (from the drawn nodes). */
  const diskAngle = () => {
    bot.remember(); bot.sync(1);
    const rel = node('main').quaternion.clone().invert().multiply(node('2:disk').quaternion);
    return new Euler().setFromQuaternion(rel, 'YXZ').y;
  };
  bot.aim('2:disk', 1);
  for (let i = 0; i < 1 / STEP; i++) w.step();
  assert.ok(Math.abs(diskAngle() - 1) < 0.05, `the servo turned to 1 rad (${diskAngle().toFixed(3)})`);
  bot.aim('2:disk', 3);
  for (let i = 0; i < 1 / STEP; i++) w.step();
  assert.ok(Math.abs(diskAngle() - QUARTER) < 0.08, `but no further than its limit (${diskAngle().toFixed(3)})`);
  bot.reset([5, 0.05, 5], 0);
  assert.ok(new Vector3().copy(bot.main.translation()).distanceTo(new Vector3(5, 0.05, 5)) < 1e-6, 'reset moves it back');
  for (let i = 0; i < 1 / STEP; i++) w.step();
  assert.ok(Math.abs(diskAngle()) < 0.05, `and the servo stays straight after reset (${diskAngle().toFixed(3)})`);
  w.dispose();
});

test('a servo told to go far past its limit goes to the limit and stays on its pivot', async () => {
  const w = await createWorld();
  w.addFloor(200, 200);
  const r = { id: 's', parts: [{ n: 1, part: 'test-car' }, { n: 2, part: 'test-servo', on: [1, 'top'] }, { n: 3, part: 'test-box', on: [2, 'disk'] }] };
  const bot = addRobot(w, buildRobot(r, () => {}), { pos: [0, 0.05, 0] });
  let fastest = 0;
  for (const angle of [40, -1000, Infinity, NaN]) {
    bot.aim('2:disk', angle);
    for (let i = 0; i < 0.5 / STEP; i++) { w.step(); fastest = Math.max(fastest, Math.hypot(...Object.values(bot.body('2:disk').angvel()))); }
  }
  const car = bot.main.translation(), disk = bot.body('2:disk').translation();
  const turn = new Quaternion().copy(bot.main.rotation()).invert().multiply(new Quaternion().copy(bot.body('2:disk').rotation()));
  assert.ok(fastest < 200, `the disk never spins wildly (fastest ${fastest.toFixed(1)} rad/s; a swing from limit to limit peaks near 70)`);
  assert.ok(Math.hypot(disk.x - car.x, disk.y - car.y - 2.1, disk.z - car.z) < 0.05, 'the disk is still on its pivot');
  assert.ok(Math.abs(new Euler().setFromQuaternion(turn, 'YXZ').y - QUARTER) < 0.08, 'it stands at its limit (the last real order: as far as it goes)');
  assert.equal(bot.isWild(), false);
  w.dispose();
});

test('driving with something that is not a number drives nothing', async () => {
  const { w, bot, p } = await driveCar(1, NaN, NaN);
  assert.ok(!bot.isWild() && Math.hypot(p.x, p.z) < 0.1, `the car stands still (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`);
  w.dispose();
});

test('a robot that reaches below its root starts standing on its lowest point, not stuck in the floor', async () => {
  // a second car on the front of the first, tipped forward: its body hangs 0.95 below the first car's wheels
  const r = { id: 'd', parts: [{ n: 1, part: 'test-car' }, { n: 2, part: 'test-car', on: [1, 'front'] }] };
  const built = buildRobot(r, () => {});
  assert.ok(Math.abs(reachBelow(built) - 0.95) < 1e-9, `it reaches ${reachBelow(built)} below its origin`);
  assert.equal(reachBelow(buildRobot(car(), () => {})), 0, 'a plain car stands on its origin');
  const w = await createWorld();
  w.addFloor(200, 200);
  const bot = addRobot(w, built, { pos: [3, 0.05, 4] });
  assert.ok(Math.abs(bot.main.translation().y - 1) < 1e-6, 'it is lifted by what hangs below');
  let fastest = 0;
  for (let i = 0; i < 1 / STEP; i++) { w.step(); fastest = Math.max(fastest, Math.hypot(...Object.values(bot.main.linvel()))); }
  assert.ok(fastest < 15 && !bot.isWild(), `nothing throws it (fastest ${fastest.toFixed(1)} units/s)`);
  bot.reset();
  assert.ok(Math.abs(bot.main.translation().y - 1) < 1e-6, 'and "start again" lifts it the same way');
  w.dispose();
});

test('a robot whose physics broke (NaN) is found and comes back whole after reset', async () => {
  const w = await createWorld();
  w.addFloor(200, 200);
  const bot = addRobot(w, buildRobot(car(), () => {}), { pos: [0, 0.05, 0] });
  bot.body('1:wheelL').setAngvel({ x: NaN, y: 0, z: 0 }, true);
  assert.equal(bot.isWild(), true, 'a NaN spin counts as wild');
  bot.reset();
  assert.equal(bot.isWild(), false);
  for (let i = 0; i < 0.5 / STEP; i++) w.step();
  bot.drive(1, 0);
  for (let i = 0; i < 2 / STEP; i++) w.step();
  assert.ok(bot.main.translation().z > 15 && !bot.isWild(), `it drives again (${bot.main.translation().z.toFixed(1)})`);
  w.dispose();
});

test('a saved robot comes through loading the save unchanged', () => {
  assert.deepEqual(upgrade({ robots: [car()] }).robots, [car()]);
});
