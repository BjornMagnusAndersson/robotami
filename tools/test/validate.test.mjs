/* Tests for the part validator itself (tools/validate.mjs): good test parts pass, broken ones are caught. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, Mesh, BoxGeometry, CylinderGeometry } from 'three/webgpu';
import { PARTS } from '../../src/parts/registry.js';
import { fitFindings, socketFindings, portFindings, colliderFindings, motionFindings, driveFindings, wireFindings, cableFindings } from '../validate.mjs';
import { buildRobot } from '../../src/parts/build.js';

const PAINT = { main: 'emerald', metal: 'steel', stripe: null };
const QUARTER = Math.PI / 2;

/** A box mesh with its bottom at y0. */
const block = (w, h, d, y0 = 0) => { const m = new Mesh(new BoxGeometry(w, h, d)); m.position.y = y0 + h / 2; return m; };

/** A 1×1×1 block part with a top socket; `change` overrides fields to break it on purpose. */
const blockPart = (id, change = {}) => ({
  id, family: 'look', power: 'none', mass: 0.2, size: [1, 1, 1], paint: PAINT,
  sockets: [{ id: 'top', pos: [0, 1, 0], normal: [0, 1, 0], size: 's' }],
  collider: [{ type: 'box', size: [1, 1, 1], pos: [0, 0.5, 0] }],
  /** A plain 1×1×1 block standing on y = 0. */
  build: () => block(1, 1, 1),
  ...change,
});

PARTS.add(blockPart('v-good'));
PARTS.add(blockPart('v-sinks', { /** A block pushed 0.3 below its socket. */ build: () => block(1, 1, 1, -0.3) }));
PARTS.add(blockPart('v-floats', { /** A block lifted 0.3 above its socket. */ build: () => block(1, 1, 1, 0.3) }));
PARTS.add(blockPart('v-too-big', { size: [0.6, 1, 1] }));
PARTS.add(blockPart('v-socket-off', { sockets: [{ id: 'top', pos: [0, 1.4, 0], normal: [0, 1, 0] }, { id: 'in', pos: [0, 1, 0], normal: [0, -1, 0] }] }));
PARTS.add(blockPart('v-thin-collider', { collider: [{ type: 'box', size: [0.2, 0.2, 0.2], pos: [0, 0.5, 0] }] }));

/** A wheel link spinning about X. */
const wheel = pos => ({ pos, axis: [1, 0, 0], joint: 'motor', mass: 0.5, collider: [{ type: 'cylinder', r: 1, h: 0.8, rot: [0, 0, QUARTER] }] });
/** A wheel mesh group named like its link. */
const wheelMesh = (name, x) => { const g = new Group(); g.name = name; g.position.set(x, 1, -0.8); const t = new Mesh(new CylinderGeometry(1, 1, 0.8)); t.rotation.z = QUARTER; g.add(t); return g; };
PARTS.add({
  id: 'v-car', family: 'chassis', power: 'motor', draw: 2, mass: 3, size: [5, 2, 4], paint: PAINT, port: [0, 1, -2], portDir: [0, 0, -1],
  sockets: [{ id: 'top', pos: [0, 1.5, 0], normal: [0, 1, 0] }],
  collider: [{ type: 'box', size: [3.4, 1, 4], pos: [0, 1, 0] }, { type: 'ball', r: 0.5, pos: [0, 0.5, 1.5], friction: 0.05 }],
  links: { wheelL: wheel([2.1, 1, -0.8]), wheelR: wheel([-2.1, 1, -0.8]) },
  /** A box body on two named wheels and a ball. */
  build() {
    const g = new Group();
    g.add(block(3.4, 1, 4, 0.5), wheelMesh('wheelL', 2.1), wheelMesh('wheelR', -2.1));
    const ball = new Mesh(new BoxGeometry(1, 1, 1)); ball.position.set(0, 0.5, 1.5); g.add(ball);
    return g;
  },
});
PARTS.add({
  id: 'v-servo', family: 'mover', power: 'servo', draw: 1, mass: 0.3, size: [1, 1, 1], paint: PAINT, port: [0, 0.2, 0.5], portDir: [0, 0, 1],
  sockets: [], collider: [{ type: 'box', size: [1, 0.6, 1], pos: [0, 0.3, 0] }],
  links: { disk: { pos: [0, 0.6, 0], axis: [0, 1, 0], joint: 'servo', mass: 0.1, limits: [-QUARTER, QUARTER], collider: [{ type: 'cylinder', r: 0.5, h: 0.4, pos: [0, 0.2, 0] }] } },
  /** A box with a disk on top. */
  build() { const g = new Group(), d = new Group(); d.name = 'disk'; d.position.y = 0.6; d.add(block(1, 0.4, 1)); g.add(block(1, 0.6, 1), d); return g; },
});
PARTS.add({ ...blockPart('v-battery'), power: 'source', capacity: 5, energy: 8, port: [0, 0.5, 0.5], portDir: [0, 0, 1] });

test('a good part passes every check', async () => {
  for (const check of [fitFindings, socketFindings, colliderFindings]) assert.deepEqual(check(PARTS.get('v-good')), []);
  assert.deepEqual(await motionFindings(PARTS.get('v-servo')), []);
});

test('sinking, floating and sticking out are caught', () => {
  assert.match(fitFindings(PARTS.get('v-sinks')).join(), /sinks into the parent/);
  assert.match(fitFindings(PARTS.get('v-floats')).join(), /floats 0\.30/);
  assert.match(fitFindings(PARTS.get('v-too-big')).join(), /sticks out/);
});

test('a socket off the surface or facing inward is caught', () => {
  const found = socketFindings(PARTS.get('v-socket-off')).join('\n');
  assert.match(found, /socket top: no surface under it|socket top: 0\.40 away/);
  assert.match(found, /socket in: .*(inward|no surface)/);
});

test('a power port or its twin off the surface, facing into the part, or facing one side with no twin facing the other, is caught', () => {
  const servo = PARTS.get('v-servo'), back = { pos: [0, 0.2, -0.5], dir: [0, 0, -1] };
  assert.deepEqual(portFindings({ ...servo, twinPorts: [back] }), [], 'a gland on each of two faces');
  assert.deepEqual(portFindings({ ...servo, twinPorts: [{ pos: [0.5, 0.2, 0], dir: [1, 0, 0] }, { pos: [-0.5, 0.2, 0], dir: [-1, 0, 0] }] }), [], 'a gland on each side');
  assert.match(portFindings({ ...servo, twinPorts: [{ pos: [0, 0.2, -0.9], dir: [0, 0, -1] }] }).join(), /twinPorts\[0\]: 0\.40 away from the surface/);
  assert.match(portFindings({ ...servo, twinPorts: [{ pos: [0, 0.2, -0.5], dir: [0, 0, 1] }] }).join(), /twinPorts\[0\]: (no surface behind it|.*in front of it)/);
  // Spegla puts it on the other side as its mirror image: a gland out of its right side needs one out of its left
  assert.match(portFindings({ ...servo, twinPorts: [{ pos: [-0.5, 0.2, 0], dir: [-1, 0, 0] }] }).join(), /twinPorts\[0\]: faces right with no twin facing left/);
  assert.match(portFindings({ ...servo, port: [0, 0.2, 0.2] }).join(), /port: -0\.30 away from the surface/);
});

test('colliders much smaller than the mesh are caught', () => {
  assert.match(colliderFindings(PARTS.get('v-thin-collider')).join(), /don't match the mesh/);
});

test('the test car checks out: wheels spin, it drives and turns', async () => {
  const car = PARTS.get('v-car');
  for (const check of [fitFindings, socketFindings, colliderFindings]) assert.deepEqual(check(car), [], check.name);
  assert.deepEqual(await motionFindings(car), []);
  assert.deepEqual(await driveFindings({ id: 'c', parts: [{ n: 1, part: 'v-car' }] }), []);
});

test('a cable that runs into the robot is caught', () => {
  // the car's port on its back face, but saying the cable leaves forwards – straight into the car's body
  PARTS.add({ ...PARTS.get('v-car'), id: 'v-car-inward', portDir: [0, 0, 1] });
  const robot = { id: 'w', parts: [{ n: 1, part: 'v-car-inward' }, { n: 2, part: 'v-battery', on: [1, 'top'] }], wires: [{ from: 2, to: 1 }] };
  assert.match(cableFindings(buildRobot(robot, () => {})).join(), /wire 2→1: the cable passes through the robot/);
  // the car with its port on its top, behind the battery, and a battery whose port faces it: a short clean arch
  PARTS.add({ ...PARTS.get('v-car'), id: 'v-car-top', port: [0, 1.5, -1.5], portDir: [0, 1, 0] });
  PARTS.add({ ...PARTS.get('v-battery'), id: 'v-battery-back', port: [0, 0.5, -0.5], portDir: [0, 0, -1] });
  const good = { ...robot, parts: [{ n: 1, part: 'v-car-top' }, { n: 2, part: 'v-battery-back', on: [1, 'top'] }] };
  assert.deepEqual(cableFindings(buildRobot(good, () => {})), []);
});

test('wires must go from a power port to a powered port', () => {
  const robot = { parts: [{ n: 1, part: 'v-car' }, { n: 2, part: 'v-battery' }, { n: 3, part: 'v-good' }], wires: [{ from: 2, to: 1 }, { from: 1, to: 3 }] };
  assert.deepEqual(wireFindings(robot, PARTS.get), ['wire 1→3: starts at a part that gives no power', 'wire 1→3: the part has no power-in port']);
});
