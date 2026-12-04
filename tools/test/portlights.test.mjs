// @ts-check
/* The brain's port lights (D-106): one light glows on the brain's brow for every brain port the robot uses
   (portsOf: a whole side of wheels is one, lights and batteries none), so a full brain is a full row – on the pad,
   in Smíða and in the hall alike (they all build the robot with buildRobot). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PARTS } from '../../src/parts/index.js';
import { buildRobot, pieceOf } from '../../src/parts/build.js';
import { starterRobot } from '../../src/parts/starter.js';
import { portsOf } from '../../src/parts/drive.js';
import { addPart, removePart, swapPart, freeSockets, portLimit } from '../../src/workshop/edit.js';
import { createBench } from '../../src/workshop/bench.js';
import { glow, glass, lookOf } from '../../src/gfx/paint.js';
import { CYAN } from '../../src/gfx/ports.js';
import { BUILDS } from '../builds.mjs';

const LIT = glow(CYAN, 3);

/** The brain's port lights on a built robot (the strip they stand in left out): [lit, all]. @param {Built} built */
function lights(built) {
  const brain = built.parts.find(p => p.def.family === 'brain');
  const row = pieceOf(built, brain).getObjectByName('portLights').children.slice(1);
  return [row.filter(light => /** @type {any} */ (light).material === LIT).length, row.length];
}

/** The lights of a robot built from saved data, checked against its ports: [lit, all]. @param {SavedRobot} robot */
const litOn = robot => lights(buildRobot(robot, () => {}));

/** A robot with Ofurheili and every one of its 12 ports in use: the full Heili robot's brain swapped, then claws. */
function fullSuper() {
  const full = BUILDS.fullBrain();
  let robot = swapPart(full, full.parts.find(p => p.part === 'brain').n, 'brain-super').robot;
  for (const spot of freeSockets(robot).filter(f => f.n === 1)) {
    if (portsOf(robot) === 12) break;
    const added = addPart(robot, { part: 'claw', on: [spot.n, spot.socket] });
    if (added.n !== null) robot = added.robot;
  }
  return robot;
}

test('port lights: one lit for each port in use – the starter 3/8, the owner\'s robot 5/8, a full Heili 8/8', () => {
  assert.deepEqual(litOn(starterRobot()), [3, 8]);
  assert.deepEqual(litOn(BUILDS.armBoxCar()), [5, 8]);
  assert.deepEqual(litOn(BUILDS.fullBrain()), [8, 8]);
  for (const [name, make] of Object.entries(BUILDS)) {
    const robot = make();
    assert.deepEqual(litOn(robot), [portsOf(robot), portLimit(robot)], name);
  }
});

test('port lights: Ofurheili has 12 – the gift day\'s robot 3/12, every port in use 12/12', () => {
  assert.deepEqual(litOn(BUILDS.superBrain()), [3, 12]);
  const top = fullSuper();
  assert.equal(portsOf(top), 12);
  assert.deepEqual(litOn(top), [12, 12]);
});

test('port lights: a friend\'s over-full robot (Heili with 10) lights all 8; a brain on its own (tray, crate) none', () => {
  const top = fullSuper(), over = { ...top, parts: top.parts.map(p => (p.part === 'brain-super' ? { ...p, part: 'brain' } : p)) };
  assert.deepEqual(litOn(over), [8, 8]);
  for (const id of ['brain', 'brain-super']) {
    const def = PARTS.get(id), row = def.build(lookOf(def.paint)).getObjectByName('portLights').children.slice(1);
    assert.deepEqual([row.filter(l => /** @type {any} */ (l).material === LIT).length, row.length], [0, def.ports], id);
    assert.ok(row.every(l => /** @type {any} */ (l).material === glass()), `${id}: the unlit ones are dark glass`);
  }
});

test('port lights: follow his changes on the bench – a claw on, one more; an arm off, fewer; undo, as before', () => {
  const game = { state: { robots: [] }, persist() {} };
  const bench = createBench({ game, shop: /** @type {any} */ ({ showRobot: r => buildRobot(r, () => {}), assemble: () => null }), calm: () => true });
  bench.show();
  assert.deepEqual(lights(bench.built), [3, 8], 'the starter');
  const spot = freeSockets(bench.robot).find(f => f.n === 1);
  bench.change(addPart(bench.robot, { part: 'claw', on: [spot.n, spot.socket] }).robot);
  assert.deepEqual(lights(bench.built), [4, 8], 'a claw more');
  const servo = bench.robot.parts.find(p => p.part === 'servo-disk').n;
  bench.change(removePart(bench.robot, servo).robot);
  assert.deepEqual(lights(bench.built), [2, 8], 'the arm off: its servo and claw go dark');
  assert.ok(bench.undo());
  assert.deepEqual(lights(bench.built), [4, 8], 'undo');
  bench.change(swapPart(bench.robot, bench.robot.parts.find(p => p.part === 'brain').n, 'brain-super').robot);
  assert.deepEqual(lights(bench.built), [4, 12], 'Ofurheili dropped on Heili: the same ports, a longer row');
});

test("port lights: building leaves the saved robot alone; the lights are glued into the robot's batches (no draw more)", () => {
  const robot = starterRobot(), saved = JSON.stringify(robot), built = buildRobot(robot, () => {});
  assert.equal(JSON.stringify(robot), saved, 'nothing written into the save');
  const brain = built.parts.find(p => p.def.family === 'brain'), row = pieceOf(built, brain).getObjectByName('portLights');
  row.traverse(o => { if (/** @type {any} */ (o).isMesh) assert.equal(o.visible, false, 'drawn by a batch, not on its own'); });
  assert.equal(built.batches.filter(b => b.material === LIT).length, 1, "the lit ones share one batch with the car's cyan lights");
  assert.equal(built.batches.filter(b => b.material === glass()).length, 1, "the dark ones share the visor's");
});
