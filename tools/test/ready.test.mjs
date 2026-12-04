/* Unit tests for ready wiring (KID-REVIEW #1, #15): a change makes his robot more fun straight away.
   - A new robot from the garage drives at once: every base, with the power model on, as in the hall – no trip to Víra.
   - A part that uses power plugs itself into a battery (src/workshop/edit.js plugIn) with an ordinary wire: added to
     the starter robot, every such part gets power at once; one undo takes the part and its wire away together.
   - The battery that suits it: the same ⚡ first, then one with room; a new battery takes the parts with no power.
   - No battery: no wire, and Hannes's goal is the battery. In a lesson only the wires its step allows (the gate).
   - 300 random building sessions (adds, mirrors, take-offs, battery swaps): never past the brain's port limit, never a
     part wired twice, and a part put on has power whenever the robot has a battery. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PARTS } from '../../src/parts/index.js';
import { starterRobot } from '../../src/parts/starter.js';
import { buildRobot } from '../../src/parts/build.js';
import { addPart, removePart, mirrorPart, freeSockets, plugIn, BRAIN_PORTS } from '../../src/workshop/edit.js';
import { bases, newRobot } from '../../src/workshop/garage.js';
import { createBench } from '../../src/workshop/bench.js';
import { nextGoal } from '../../src/workshop/goal.js';
import { balanceOf } from '../../src/workshop/balance.js';
import { createPower, needsPower, poweredParts } from '../../src/sim/power.js';
import { createWorld, STEP } from '../../src/sim/world.js';
import { addRobot } from '../../src/sim/robot.js';
import { SQUARE } from '../../src/logic/run.js';
import { createAllow } from '../../src/learn/allow.js';
import { createRng } from '../../src/core/rng.js';
import { wireFindings } from '../validate.mjs';

/** The definition of part n of a robot. */
const defOf = (robot, n) => PARTS.get(robot.parts.find(p => p.n === n)?.part);

/** A part added on socket `socket` of part `on` (or its first free one), plugged in as the build screen does it. */
function add(robot, part, on, socket = null) {
  const spot = freeSockets(robot).find(f => f.n === on && (socket === null || f.socket === socket));
  const added = addPart(robot, { part, on: [spot.n, spot.socket] });
  assert.notEqual(added.n, null, `${part} goes on (${added.why})`);
  return { robot: plugIn(added.robot, [added.n]), n: added.n };
}

/**
 * Hold ⬆ for `seconds` in physics with the power model on, the way the hall does it (src/scenes/testdrive.js).
 * Returns the squares driven and the power state of every part that uses power.
 */
async function driveAhead(data, seconds) {
  const w = await createWorld();
  w.addFloor(400, 400);
  const built = buildRobot(data, () => assert.fail('nothing unknown')), bot = addRobot(w, built, { pos: [0, 0.05, 0] });
  const power = createPower(built.robot), start = { ...bot.main.translation() };
  bot.power(power.gains);
  for (let i = 0; i < seconds / STEP; i++) {
    bot.drive(1, 0);
    if (power.step(bot.work)) bot.power(power.gains);
    w.step();
    bot.remember();
  }
  const end = bot.main.translation();
  w.dispose();
  return { squares: Math.hypot(end.x - start.x, end.z - start.z) / SQUARE, states: power.users.map(u => u.state) };
}

for (const base of bases()) {
  test(`a new robot on ${base.id} drives at once: ≥ 2 squares in 3 s of ⬆ with no edits, standing, its wires sensible`, async () => {
    const robot = newRobot(base.id, { id: 'r', name: 'r' });
    assert.ok(robot.parts.some(p => p.part === 'brain') && robot.parts.some(p => defOf(robot, p.n).power === 'source'), 'a brain and a battery');
    const users = robot.parts.filter(p => needsPower(defOf(robot, p.n))).map(p => p.n);
    assert.deepEqual([...poweredParts(robot)].sort(), users.sort(), 'every part that uses power is wired');
    assert.equal(balanceOf(buildRobot(robot, () => {})).worst.verdict, 'green', 'it stands steady (the weight view is green)');
    assert.deepEqual(wireFindings(robot, PARTS.get), []);
    const { squares, states } = await driveAhead(robot, 3);
    console.log(`  ${base.id}: ${squares.toFixed(1)} squares in 3 s (${states.join(', ')})`);
    assert.ok(squares >= 2, `it drives (${squares.toFixed(1)} squares)`);
    assert.ok(states.every(s => s !== 'off'), 'every part has power');
  });
}

test('every part that uses power, added to the starter robot, has power at once – one undo takes the part and its wire', () => {
  const users = PARTS.all().filter(def => needsPower(def));
  assert.ok(users.length >= 10, 'wheels, servos, claws, lamps, tools, gift parts …');
  for (const def of users) {
    const game = { state: { robots: [] }, persist() {} };
    const bench = createBench({ game, shop: /** @type {any} */ ({ showRobot: r => buildRobot(r, () => {}), assemble: () => null }), calm: () => true });
    bench.show();
    const before = bench.robot, spot = freeSockets(before).find(f => f.n === 1);
    const { robot, n } = addPart(before, { part: def.id, on: [spot.n, spot.socket] });
    bench.change(plugIn(robot, [n]));
    assert.deepEqual(bench.robot.wires.at(-1), { from: 3, to: n }, `${def.id}: wired to the battery box`);
    const power = createPower(bench.robot);
    power.step(() => 0);
    assert.notEqual(power.users.find(u => u.n === n).state, 'off', `${def.id} has power`);
    assert.ok(bench.undo(), 'one undo');
    assert.equal(JSON.stringify([bench.robot.parts, bench.robot.wires]), JSON.stringify([before.parts, before.wires]), `${def.id}: part and wire gone together`);
    assert.equal(bench.canUndo, false, 'in one step');
  }
});

test('the battery that suits it: the same ⚡ first, then one with room for it; mirrored parts plug in too', () => {
  let { robot, n: pack } = add(starterRobot(), 'power-pack', 1, 'top-back-left');           // a Hleðslupakki (⚡2) beside the battery box (⚡1)
  assert.equal(robot.wires.length, 3, 'a new battery takes only parts with no power: the starter has none');
  const strong = add(robot, 'servo-strong', 1, 'front');
  assert.deepEqual(strong.robot.wires.at(-1), { from: pack, to: strong.n }, 'a Kraftservó (⚡2) on the Hleðslupakki');
  const servo = add(strong.robot, 'servo-disk', 1, 'left');
  assert.deepEqual(servo.robot.wires.at(-1), { from: 3, to: servo.n }, 'a Servó (⚡1) on the battery box');
  // two battery boxes: the first is full (the starter draws 4 of its 5), so a Stórhjól (draws 2) goes on the second
  ({ robot } = add(starterRobot(), 'power-aa', 1, 'top-back-left'));
  const second = robot.parts.at(-1).n, wheel = add(robot, 'mover-wheel-big', 1);
  assert.deepEqual(wheel.robot.wires.at(-1), { from: second, to: wheel.n }, 'the one with room');
  // a mirrored servo plugs into the same battery as the one it copies; one with no wire is plugged in all the same
  const bare = { ...servo.robot, wires: servo.robot.wires.filter(w => w.to !== servo.n) };
  const mirrored = mirrorPart(bare, servo.n);
  assert.ok(mirrored.ns.length, 'it mirrors');
  const wired = plugIn(mirrored.robot, mirrored.ns);
  assert.ok(poweredParts(wired).has(mirrored.ns[0]), 'the copy has power');
});

test('a new battery plugs in every part with no power: a battery swap leaves nothing dead', () => {
  const { robot: gone } = removePart(starterRobot(), 3);
  assert.deepEqual(gone.wires, [], 'the battery box taken off: its three wires go with it');
  assert.equal(nextGoal(gone), 'goalBattery', 'Hannes: "Settu rafhlöðu á!"');
  const { robot: lone } = add(gone, 'servo-disk', 1);
  assert.deepEqual(lone.wires, [], 'no battery: no wire');
  const { robot, n } = add(lone, 'power-pack', 1);
  const users = robot.parts.filter(p => needsPower(defOf(robot, p.n))).map(p => p.n);
  assert.deepEqual(robot.wires, users.map(to => ({ from: n, to })), 'the new pack takes the car, the servo, the claw and the new servo');
});

test('in a lesson only the wires its step allows plug themselves in; in free play any', () => {
  const gate = createAllow(), added = addPart(starterRobot(), { part: 'servo-disk', on: [2, 'right'] });
  gate.set({ parts: ['servo-disk'], sockets: ['2:right'] });
  assert.equal(plugIn(added.robot, [added.n], gate.wire), added.robot, 'a step that adds a part but lays no wire: none');
  gate.set({ parts: ['servo-disk'], sockets: ['2:right'], wires: [`3:${added.n}`] });
  assert.equal(plugIn(added.robot, [added.n], gate.wire).wires.length, 4, 'a step that allows the wire: it plugs in');
  gate.set(null);
  assert.equal(plugIn(added.robot, [added.n], gate.wire).wires.length, 4, 'free play');
});

test('300 random building sessions: never past the port limit, never a part wired twice, a part put on has power while a battery is on', () => {
  const tray = PARTS.all();
  /** True when every part numbered in `ns` that uses power has power, or the robot has no battery to give it. */
  const fed = (robot, ns) => !robot.parts.some(p => defOf(robot, p.n).power === 'source')
    || ns.every(n => !needsPower(defOf(robot, n)) || poweredParts(robot).has(n));
  for (let i = 0; i < 300; i++) {
    const rng = createRng(`ready:${i}`);
    let robot = newRobot(rng.pick(bases()).id, { id: 'r', name: 'r' });
    for (let step = 0; step < 30; step++) {
      const roll = rng.next();
      if (roll < 0.65) {
        const spot = rng.pick(freeSockets(robot));
        if (!spot) continue;
        const added = addPart(robot, { part: rng.pick(tray).id, on: [spot.n, spot.socket], turn: rng.int(0, 3) });
        if (added.n !== null) robot = plugIn(added.robot, [added.n]);
        const ns = defOf(robot, added.n)?.power === 'source' ? robot.parts.map(p => p.n) : [added.n];
        assert.ok(added.n === null || fed(robot, ns), `session ${i} step ${step}: ${added.robot.parts.at(-1).part} put on, something has no power`);
      } else if (roll < 0.8) {
        const part = rng.pick(robot.parts.slice(1));
        const mirrored = part ? mirrorPart(robot, part.n) : null;
        if (mirrored?.ns.length) robot = plugIn(mirrored.robot, mirrored.ns);
        assert.ok(!mirrored?.ns.length || fed(robot, mirrored.ns), `session ${i} step ${step}: a mirrored part has no power`);
      } else {
        const part = rng.pick(robot.parts.slice(1));
        if (part) robot = removePart(robot, part.n).robot;
      }
      const users = robot.parts.filter(p => needsPower(defOf(robot, p.n)));
      const where = `session ${i} step ${step}`;
      assert.ok(users.length <= BRAIN_PORTS, `${where}: ${users.length} parts on the brain`);
      const ends = robot.wires.map(w => w.to);
      assert.equal(new Set(ends).size, ends.length, `${where}: a part wired twice`);
    }
  }
});
