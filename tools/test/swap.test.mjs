/* Unit tests for swapping (KID-REVIEW #4: a gift is fun the moment he opens it):
   - A part dropped on one of its own kind takes its place (swapPart in src/workshop/edit.js): the same number, socket
     and turn, what sits on it stays on, its wires stay – a mirrored pair swaps both; one change, so one undo.
   - "Prófa núna" fits a gift's part for him (fitGift): on 14 Dec the starter's Servó becomes the Kraftservó, arm and
     claw on, and a Hleðslupakki comes fitted and wired to it – in the hall its arm runs at full strength at once (not
     "máttlaus" on the battery box); one undo gives the robot back byte for byte. No part of its kind: no fit (the tray
     opens as before). Tröllahjól (19 Dec) the same way on a robot with wheels – and on the starter, whose wheels are
     part of its car, a pair goes on the car's sides (D-104): it drives straight and faster, still steady.
   - Something on the old part with no socket on the new one: no swap (the normal refusal). In a lesson only where the
     step lets the old part come off and the new one on (the gate).
   - 300 random robots and every example build: a swap never loses a part or a wire. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PARTS } from '../../src/parts/index.js';
import { starterRobot } from '../../src/parts/starter.js';
import { buildRobot } from '../../src/parts/build.js';
import { kindOf, canSwap, swapping, swapPart, fitGift, addPart, mirrorPart, freeSockets, plugIn } from '../../src/workshop/edit.js';
import { swapSpots, seatOn } from '../../src/workshop/place.js';
import { createBench } from '../../src/workshop/bench.js';
import { balanceOf } from '../../src/workshop/balance.js';
import { GIFTS, giftPaint, giftPart } from '../../src/rewards/gifts.js';
import { createPower, needsPower, poweredParts } from '../../src/sim/power.js';
import { createWorld, STEP } from '../../src/sim/world.js';
import { addRobot } from '../../src/sim/robot.js';
import { createLimbs } from '../../src/sim/limbs.js';
import { createAllow } from '../../src/learn/allow.js';
import { createRng } from '../../src/core/rng.js';
import { randomRobot, cleanFindings } from '../fuzz.mjs';
import { cleanRobot } from '../../src/parts/robot.js';
import { portsOf, matesOf } from '../../src/parts/drive.js';
import { driveFindings, wireFindings, cableFindings } from '../validate.mjs';
import { BUILDS, POWER_BUILDS } from '../builds.mjs';

/** Building must not report anything. */
const strict = (code, detail) => assert.fail(`${code} ${detail}`);
/** The definition of part n of a robot. */
const defOf = (robot, n) => PARTS.get(robot.parts.find(p => p.n === n)?.part);
/** A gift by its id. */
const gift = id => GIFTS.find(g => g.id === id);
/** What "Prófa núna" passes to fitGift for a gift: its part in the crate's paint, and what it brings. */
const fitOf = (robot, g) => fitGift(robot, giftPart(g), { paint: giftPaint(g, PARTS.get(giftPart(g)).paint), brings: g.brings });

/**
 * The robot's first arm in physics with the power model on, as in the hall: the arm held down for 2 s, then the arm-up
 * button held until it is all the way up. Returns the steps that took and the servo's power state while it lifted.
 */
async function armUp(data) {
  const w = await createWorld();
  w.addFloor(400, 400);
  const built = buildRobot(data, strict), bot = addRobot(w, built, { pos: [0, 0.05, 0] });
  const limbs = createLimbs(bot, built, STEP), power = createPower(built.robot), [shoulder] = limbs.joints.arm;
  bot.power(power.gains);
  /** One physics step with the power model. */
  const step = () => { if (power.step(bot.work)) bot.power(power.gains); w.step(); bot.remember(); };
  for (let i = 0; i < 2 / STEP; i++) { limbs.reach('arm', shoulder.span, shoulder.key); step(); }
  let upAt = Infinity, state = '';
  for (let i = 0; i < 4 / STEP && upAt === Infinity; i++) {
    if (limbs.reach('arm', 0, shoulder.key)) upAt = i;
    if (bot.work(shoulder.n)) state = power.users.find(u => u.n === shoulder.n).state;
    step();
  }
  w.dispose();
  return { upAt, state, n: shoulder.n };
}

/** A bench on a pretend shop (no pictures, no show), with `robot` as his saved robot. */
function benchWith(robot) {
  const game = { state: { robots: [robot] }, persist() {} };
  const bench = createBench({ game, shop: /** @type {any} */ ({ showRobot: r => buildRobot(r, () => {}), assemble: () => null }), calm: () => true });
  bench.show();
  return bench;
}

/**
 * Problems with a swap of `before` into `after` (ns = the numbers swapped for part `id`): every part is still there
 * under its number, on the same socket, turned the same; only the swapped ones changed, into `id`; and every wire is
 * still there – or the part it fed (or its wheel side) got a better-suited one (replug), or no longer uses power (a free
 * wheel).
 */
function swapFindings(before, after, ns, id) {
  const out = [], was = new Map(before.parts.map(p => [p.n, p]));
  if (after.parts.length !== before.parts.length) out.push(`${before.parts.length} parts became ${after.parts.length}`);
  for (const p of after.parts) {
    const old = was.get(p.n);
    if (!old) { out.push(`part ${p.n} is new`); continue; }
    if (JSON.stringify(old.on) !== JSON.stringify(p.on) || (old.turn ?? 0) !== (p.turn ?? 0)) out.push(`part ${p.n} moved`);
    if (ns.includes(p.n) ? p.part !== id : p.part !== old.part) out.push(`part ${p.n} is ${p.part}`);
  }
  for (const wire of before.wires) {
    const kept = after.wires.some(w => w.from === wire.from && w.to === wire.to);
    const moved = ns.some(n => matesOf(after, n).includes(wire.to)) && after.wires.some(w => w.to === wire.to);
    const unused = ns.includes(wire.to) && !needsPower(PARTS.get(id));
    if (!kept && !moved && !unused) out.push(`the wire ${wire.from}→${wire.to} is lost`);
  }
  return out;
}

test('kinds: servos, wheels, batteries and brains swap among their own; the rest are one of a kind', () => {
  const kinds = Object.groupBy(PARTS.all().filter(kindOf), kindOf);
  assert.deepEqual(kinds.servo.map(d => d.id), ['servo-disk', 'servo-strong']);
  assert.deepEqual(kinds.wheel.map(d => d.id).sort(), ['mover-wheel', 'mover-wheel-big', 'mover-wheel-free', 'mover-wheel-monster']);
  assert.ok(kinds.power.length === 5, 'every battery');
  assert.deepEqual(kinds.brain.map(d => d.id), ['brain', 'brain-super'], 'Heili and Ofurheili (no new code for brains)');
  for (const id of ['chassis-car3', 'arm-short', 'claw', 'turntable', 'mover-caster', 'mover-feet', 'booster', 'light']) assert.equal(kindOf(PARTS.get(id)), null, id);
  const robot = starterRobot();
  assert.ok(canSwap(robot, 4, 'servo-strong') && canSwap(robot, 3, 'power-pack'));
  assert.ok(!canSwap(robot, 4, 'servo-disk'), 'the same part: no swap');
  assert.ok(!canSwap(robot, 4, 'mover-wheel') && !canSwap(robot, 5, 'arm-long') && !canSwap(robot, 99, 'servo-strong'), 'another kind, one of a kind, no such part');
});

test('14 Dec: "Prófa núna" swaps the starter\'s Servó for the Kraftservó where it sits and fits a Hleðslupakki wired to it', async () => {
  const before = starterRobot(), checker = gift('gift-checker'), fitted = fitOf(before, checker);
  assert.ok(fitted, 'it fits');
  const { robot, added, removed } = fitted;
  assert.equal(JSON.stringify(before), JSON.stringify(starterRobot()), 'the robot passed in is untouched');
  assert.deepEqual(robot.parts.map(p => p.part), [...before.parts.map(p => (p.n === 4 ? 'servo-strong' : p.part)), 'power-pack'], 'parts = the old ones (the Servó now a Kraftservó) + a Hleðslupakki');
  assert.deepEqual(robot.parts.slice(0, 6).map(p => [p.n, p.on, p.turn]), before.parts.map(p => [p.n, p.on, p.turn]), 'every part where it was: arm and claw still on the servo');
  const pack = robot.parts.at(-1);
  assert.deepEqual(pack.on, [2, 'right'], "the pack on the brain's other ear: a counterweight to the arm");
  assert.deepEqual(robot.parts[3].paint, giftPaint(checker, PARTS.get('servo-strong').paint), 'the Kraftservó as the crate showed it (checker stripes)');
  assert.deepEqual(robot.wires, [{ from: 3, to: 1 }, { from: 3, to: 6 }, { from: pack.n, to: 4 }], 'the car and claw stay on the battery box; the Kraftservó is on the pack');
  assert.deepEqual([added, removed], [[4, pack.n], [4]], 'the show: the Servó flies off, the Kraftservó and the pack fly in');
  assert.deepEqual(wireFindings(robot, PARTS.get), [], 'its cables are sensible');
  const balance = balanceOf(buildRobot(robot, strict));
  assert.deepEqual([balance.verdict, balance.worst.verdict], ['green', 'green'], 'it stands as steady as before (the weight view stays green)');
  assert.deepEqual(cableFindings(buildRobot(robot, strict)), [], 'its new cable runs clear of the robot');
  const power = createPower(robot);
  power.step(() => 0);
  assert.ok(power.users.every(u => u.state !== 'off' && u.state !== 'weak'), `everything works fully (${power.users.map(u => `${u.n}:${u.state}`)})`);

  const [old, strong, weak] = [await armUp(before), await armUp(robot), await armUp(fitGift(before, 'servo-strong').robot)];
  console.log(`  arm all the way up: the Servó after ${old.upAt} steps (${old.state}), the fitted Kraftservó after ${strong.upAt} (${strong.state}), a Kraftservó left on the battery box after ${weak.upAt} (${weak.state})`);
  assert.equal(strong.state, 'ok', 'the fitted Kraftservó works at full strength in the hall');
  assert.ok(strong.upAt <= 1.1 * old.upAt, 'it lifts as fast as his Servó did');
  assert.equal(weak.state, 'weak', '(without the pack it would be "máttlaus" …');
  assert.ok(weak.upAt > 1.25 * strong.upAt, '… and slow)');
  const joint = buildRobot(robot, strict).bodies.find(b => b.key.startsWith('4:')).joint;
  assert.equal(joint.strength ?? PARTS.get('servo-strong').links.disk.strength, PARTS.get('servo-strong').links.disk.strength, 'the joint holds with the Kraftservó\'s strength');
});

test('one undo takes the whole fit back, byte for byte; the save holds the fitted robot until then', () => {
  const mine = { ...starterRobot(), id: 'r1', name: 'Bubbi' }, before = JSON.stringify(mine), bench = benchWith(mine);
  const fitted = fitOf(bench.robot, gift('gift-checker'));
  bench.change(fitted.robot, { removed: fitted.removed, added: fitted.added });
  assert.equal(bench.robot.parts.length, 7);
  assert.ok(bench.undo(), 'one undo');
  assert.equal(JSON.stringify(bench.robot), before, 'the robot as it was, byte for byte');
  assert.equal(bench.canUndo, false, 'in one step');
});

test('a robot with no servo: no fit – "Prófa núna" opens the tray on the Kraftservó as before; a pack he has already is used', () => {
  assert.equal(fitOf(BUILDS.plateCar(), gift('gift-checker')), null, 'no servo to swap');
  const withPack = plugIn(addPart(starterRobot(), { part: 'power-pack', on: [1, 'top-back-left'] }).robot, [7]);
  const { robot, added } = fitOf(withPack, gift('gift-checker'));
  assert.equal(robot.parts.filter(p => p.part === 'power-pack').length, 1, 'no second pack');
  assert.deepEqual(added, [4], 'only the Kraftservó flies in');
  assert.ok(robot.wires.some(w => w.from === 7 && w.to === 4), 'and plugs into his pack');
});

test('19 Dec: Tröllahjól takes the place of both wheels of the home-made car; it drives straight on them', async () => {
  const before = BUILDS.plateCar(), fitted = fitOf(before, gift('gift-lava'));
  assert.deepEqual([fitted.added, fitted.removed], [[2, 3], [2, 3]], 'the pair swaps both');
  assert.deepEqual(swapFindings(before, fitted.robot, [2, 3], 'mover-wheel-monster'), []);
  assert.deepEqual(fitted.robot.wires, before.wires, 'the wires stay as they were');
  assert.equal(fitted.robot.parts[1].paint.main, 'lava', 'in the crate\'s lava');
  assert.deepEqual((await driveFindings(fitted.robot)).filter(f => !f.startsWith('rests at')), []);
});

test("19 Dec on the starter: its wheels are part of its car, so Tröllahjól go on the car's sides – it drives straight and faster, steady; one undo takes them off", async () => {
  const before = starterRobot(), lava = gift('gift-lava'), fitted = fitOf(before, lava);
  assert.ok(fitted, 'it fits – never the tray as a project');
  const { robot, added, removed } = fitted;
  assert.deepEqual(robot.parts.slice(6).map(p => [p.n, p.part, p.on]), [[7, 'mover-wheel-monster', [1, 'left']], [8, 'mover-wheel-monster', [1, 'right']]], "a pair on the car's sides");
  assert.deepEqual(robot.parts.slice(0, 6), before.parts, 'everything else as it was');
  assert.deepEqual([added, removed], [[7, 8], []], 'the show: both fly in, nothing leaves');
  assert.ok(robot.parts.slice(6).every(p => p.paint.main === 'lava'), "in the crate's lava");
  assert.deepEqual(robot.wires, [...before.wires, { from: 3, to: 7 }, { from: 3, to: 8 }], 'plugged into his battery box');
  const built = buildRobot(robot, strict), balance = balanceOf(built);
  assert.ok(balance.verdict !== 'red' && balance.worst.verdict !== 'red', `the weight view is not red (${balance.verdict}, worst ${balance.worst.verdict})`);
  assert.deepEqual(wireFindings(robot, PARTS.get), []);
  assert.deepEqual(cableFindings(built), [], 'its cables run clear');
  const power = createPower(robot);
  power.step(n => (PARTS.get(robot.parts.find(p => p.n === n).part).power === 'motor' ? 1 : 0));
  assert.ok(power.users.every(u => u.state === 'ok'), `full speed ahead works fully on the battery box (${power.users.map(u => `${u.n}:${u.state}`)})`);
  assert.deepEqual((await driveFindings(robot)).filter(f => !f.startsWith('rests at')), [], 'it drives straight and turns');
  /** How fast a robot drives (units a second) in its third second of full speed ahead. */
  const speed = async data => {
    const w = await createWorld();
    w.addFloor(400, 400);
    const bot = addRobot(w, buildRobot(data, strict), { pos: [0, 0.05, 0] });
    bot.drive(1, 0);
    for (let i = 0; i < 2 / STEP; i++) w.step();
    const z = bot.main.translation().z;
    for (let i = 0; i < 1 / STEP; i++) w.step();
    const out = bot.main.translation().z - z;
    w.dispose();
    return out;
  };
  const [was, is] = [await speed(before), await speed(robot)];
  console.log(`  the starter drives ${was.toFixed(1)} u/s, on Tröllahjól ${is.toFixed(1)} u/s`);
  assert.ok(is > 1.15 * was, 'a wow: it is faster');
  assert.equal(fitOf(BUILDS.car4(), lava), null, "the 4-wheeler's sides are up on its armour (the wheels would not reach the floor): the tray");

  const mine = { ...before, id: 'r1', name: 'Bubbi' }, copy = JSON.stringify(mine), bench = benchWith(mine), fit = fitOf(bench.robot, lava);
  bench.change(fit.robot, { removed: fit.removed, added: fit.added });
  assert.equal(bench.robot.parts.length, 8);
  assert.ok(bench.undo(), 'one undo');
  assert.equal(JSON.stringify(bench.robot), copy, 'the starter as it was, byte for byte');
  assert.equal(bench.canUndo, false, 'in one step');
});

test('20 Dec: "Prófa núna" puts Ofurheili in place of his Heili: arm, claw, battery and wires stay; it stands and drives; one undo gives Heili back byte for byte', async () => {
  const before = starterRobot(), rose = gift('gift-rose-gold'), fitted = fitOf(before, rose);
  assert.ok(fitted, 'it fits');
  const { robot, added, removed } = fitted;
  assert.deepEqual([added, removed], [[2], [2]], 'the show: Heili flies off, Ofurheili flies in under the arm');
  assert.deepEqual(swapFindings(before, robot, [2], 'brain-super'), [], 'every part where it was, under its number');
  assert.deepEqual(robot.wires, before.wires, 'every wire as it was');
  assert.deepEqual(robot.parts[1].paint, giftPaint(rose, PARTS.get('brain-super').paint), 'in rose gold, as the crate showed it');
  assert.equal(robot.parts[1].paint.metal, 'rose-gold');
  const built = buildRobot(robot, strict), balance = balanceOf(built);
  assert.deepEqual([balance.verdict, balance.worst.verdict], ['green', 'green'], 'the bigger brain on top: it still stands (the weight view stays green)');
  assert.deepEqual(cableFindings(built), [], 'the cables run clear of the bigger head');
  assert.deepEqual(wireFindings(robot, PARTS.get), []);
  assert.deepEqual((await driveFindings(robot)).filter(f => !f.startsWith('rests at')), [], 'it drives as before');
  assert.ok((await armUp(robot)).upAt < Infinity, 'and its arm lifts');

  const mine = { ...before, id: 'r1', name: 'Bubbi' }, copy = JSON.stringify(mine), bench = benchWith(mine), fit = fitOf(bench.robot, rose);
  bench.change(fit.robot, { removed: fit.removed, added: fit.added });
  assert.equal(bench.robot.parts[1].part, 'brain-super');
  assert.ok(bench.undo(), 'one undo');
  assert.equal(JSON.stringify(bench.robot), copy, 'Heili back, byte for byte');
  assert.equal(bench.canUndo, false, 'in one step');
});

test('Ofurheili: dropped on Heili in Smíða and back again – every part, number and wire stays; a robot with no brain gets the tray, one with Ofurheili no fit', () => {
  const starter = starterRobot(), built = buildRobot(starter, strict);
  assert.deepEqual(swapSpots(starter, built, 'brain-super').map(s => s.swap), [2], 'brackets round his Heili while he holds Ofurheili');
  const up = swapPart(starter, 2, 'brain-super');
  assert.deepEqual(up.ns, [2]);
  assert.deepEqual(up.robot.parts[1], { ...starter.parts[1], part: 'brain-super' }, 'the same number, socket, turn and paint');
  const down = swapPart(up.robot, 2, 'brain');
  assert.equal(JSON.stringify(down.robot), JSON.stringify(starter), 'and back: the robot as it was');
  // a two-arm robot on four Hjól: both shoulders on the ears, a lamp and an eye screen on the head
  for (const make of [BUILDS.armBoxCar, BUILDS.showCar]) {
    const robot = make(), n = robot.parts.find(p => p.part === 'brain').n, swapped = swapPart(robot, n, 'brain-super');
    assert.deepEqual(swapFindings(robot, swapped.robot, [n], 'brain-super'), [], make.name);
    assert.deepEqual(swapped.robot.wires, robot.wires, `${make.name}: every wire stays`);
    assert.deepEqual(cleanFindings(buildRobot(swapped.robot, strict).robot), [], `${make.name}: builds whole`);
  }
  assert.equal(fitOf(up.robot, gift('gift-rose-gold')), null, 'Ofurheili already: nothing to fit (the tray opens)');
  assert.equal(fitOf({ ...starter, parts: [starter.parts[0]], wires: [] }, gift('gift-rose-gold')), null, 'no brain: the tray opens on it');
});

test('dropped on its own kind in Smíða: the same place, its paint and wires stay; a pair swaps both; a battery swap keeps every wire', () => {
  const starter = starterRobot();
  const servo = swapPart(starter, 4, 'servo-strong');
  assert.deepEqual(servo.ns, [4]);
  assert.deepEqual(servo.robot.parts[3], { ...starter.parts[3], part: 'servo-strong' }, 'the same number, socket, turn and paint');
  assert.deepEqual(servo.robot.wires, starter.wires, 'no better battery: the wire stays (Hannes: it wants the Hleðslupakki)');
  const battery = swapPart(starter, 3, 'power-pack');
  assert.deepEqual(battery.robot.wires, starter.wires, 'the new battery feeds what the old one fed');
  // the starter with a second arm (Spegla): both servos swap, both keep their arm and claw
  const pair = mirrorPart(starter, 4), twin = pair.ns[0];
  assert.deepEqual(swapping(pair.robot, twin, 'servo-strong'), [twin, 4], 'from either side');
  const both = swapPart(pair.robot, 4, 'servo-strong');
  assert.deepEqual(both.ns, [4, twin]);
  assert.deepEqual(swapFindings(pair.robot, both.robot, both.ns, 'servo-strong'), []);
  // free wheels for motor wheels: they get plugged in; back to free wheels: their wires go (they use no power)
  const cart = { ...BUILDS.freeCart(), parts: [...BUILDS.freeCart().parts, { n: 7, part: 'power-aa', on: [1, 'top-back'], turn: 0 }] };
  const driven = swapPart(cart, 2, 'mover-wheel');
  assert.deepEqual(driven.ns, [2, 3]);
  assert.ok(driven.ns.every(n => poweredParts(driven.robot).has(n)), 'motor wheels plug themselves in');
  assert.deepEqual(swapPart(driven.robot, 2, 'mover-wheel-free').robot.wires, [], 'free wheels need no wire');
});

test('something on the old part with no place on the new one: no swap; past the brain\'s port limit: Hannes\'s reason', () => {
  PARTS.add({ ...PARTS.get('servo-disk'), id: 'servo-test', sockets: PARTS.get('servo-disk').sockets.filter(s => s.id !== 'horn') });
  assert.equal(canSwap(starterRobot(), 4, 'servo-test'), false, 'the arm sits on the horn, which the test servo has not');
  assert.equal(swapPart(starterRobot(), 4, 'servo-test').why, 'swap');
  // seven claws on a cart of four free wheels: motor wheels would make two wheel sides – two ports more than the eight
  let robot = { ...BUILDS.freeCart(), parts: [...BUILDS.freeCart().parts, { n: 7, part: 'power-aa', on: [1, 'top-back'], turn: 0 }] };
  for (let i = 0; i < 7; i++) {
    const spot = freeSockets(robot).find(f => f.n === 6 || f.n === 1);
    const put = addPart(robot, { part: 'claw', on: [spot.n, spot.socket] });
    robot = plugIn(put.robot, [put.n]);
  }
  assert.equal(portsOf(robot), 7, 'seven ports in use');
  assert.equal(swapPart(robot, 2, 'mover-wheel').why, 'ports');
});

test('in a lesson a swap happens only where the step lets the old part come off and the new one on', () => {
  const gate = createAllow(), before = starterRobot(), after = swapPart(before, 4, 'servo-strong').robot;
  assert.ok(gate.edit(before, after), 'free play');
  gate.set({ parts: ['servo-strong'], sockets: ['2:right'] });
  assert.ok(!gate.edit(before, after), 'a step that only adds a Kraftservó elsewhere');
  gate.set({ parts: ['servo-strong'], remove: [4] });
  assert.ok(gate.edit(before, after), 'a step that swaps it');
  gate.set({ parts: ['servo-strong'], remove: [4] });
  assert.ok(!gate.edit(before, { ...after, parts: after.parts.map(p => (p.n === 4 ? { ...p, turn: 0 } : p)) }), 'turned as well: no');
});

test('the build screen\'s targets: the parts of its kind, turned as they sit, where its hologram shows', () => {
  const robot = starterRobot(), built = buildRobot(robot, strict), def = PARTS.get('servo-strong');
  const [spot] = swapSpots(robot, built, 'servo-strong');
  assert.deepEqual([spot.swap, spot.n, spot.socket, spot.turn], [4, 2, 'left', 3]);
  assert.deepEqual(swapSpots(robot, built, 'servo-disk'), [], 'not on the same part');
  assert.deepEqual(swapSpots(robot, built, 'power-pack').map(s => s.swap), [3]);
  const seat = seatOn(spot, def), placed = buildRobot(swapPart(robot, 4, 'servo-strong').robot, strict).parts.find(p => p.n === 4);
  const at = m => m.elements.map(v => v.toFixed(4)).join();
  assert.equal(at(seat.matrix), at(placed.matrix), 'the hologram sits exactly where the Kraftservó will');
});

test('300 random robots: a swap never loses a part or a wire, and the game keeps every part it kept', () => {
  const kinds = Object.groupBy(PARTS.all().filter(kindOf).filter(d => d.id !== 'servo-test'), kindOf);
  /**
   * The parts wired twice that are not a wheel of a side (whose wheels all get every battery feeding that side,
   * fillSides), and wires laid twice.
   */
  const twice = robot => robot.wires.filter((w, i) => robot.wires.some((v, j) => j < i && v.to === w.to && (v.from === w.from || matesOf(robot, w.to).length < 2)));
  let swaps = 0, robots = 0;
  for (let seed = 0; robots < 300; seed++) {
    const { data, tricks } = randomRobot(seed);
    if (tricks.length) continue;                         // (a damaged robot is cleaned when built; swaps work on saved ones)
    robots++;
    const rng = createRng(`swap:${seed}`), built = [], kept = cleanRobot(data, strict).parts.length;
    for (const p of data.parts) {
      for (const { id } of kinds[kindOf(PARTS.get(p.part))] ?? []) {
        const { robot, ns, why } = swapPart(data, p.n, id);
        if (!ns.length) { assert.ok(id === p.part || why === 'ports' || !canSwap(data, p.n, id), `${seed}: ${why}`); continue; }
        swaps++;
        const where = `robot ${seed}, part ${p.n} (${p.part} → ${id})`;
        assert.deepEqual(swapFindings(data, robot, ns, id), [], where);
        assert.deepEqual(twice(robot), [], `${where}: a part wired twice that is no wheel of a side fed by two batteries`);
        assert.equal(cleanRobot(robot, strict).parts.length, kept, `${where}: the game keeps every part it kept before (nothing reported)`);
        built.push(robot);
      }
    }
    if (built.length) assert.deepEqual(cleanFindings(buildRobot(rng.pick(built), strict).robot), [], `robot ${seed}: one of its swaps built`);
  }
  console.log(`  ${swaps} swaps on ${robots} robots`);
  assert.ok(swaps > 300, 'plenty of swaps happened');
});

test('every example build: every part of a kind swaps for every other of its kind without losing a part or a wire', () => {
  const builds = { ...BUILDS, ...POWER_BUILDS };
  let swaps = 0;
  for (const [name, make] of Object.entries(builds)) {
    const data = make(), copy = JSON.stringify(data);
    for (const p of data.parts) {
      for (const def of PARTS.all().filter(d => kindOf(d) && kindOf(d) === kindOf(PARTS.get(p.part)) && d.id !== p.part && d.id !== 'servo-test')) {
        const { robot, ns } = swapPart(data, p.n, def.id);
        if (!ns.length) continue;
        swaps++;
        assert.deepEqual(swapFindings(data, robot, ns, def.id), [], `${name}: ${p.part} ${p.n} → ${def.id}`);
        buildRobot(robot, strict);
      }
    }
    assert.equal(JSON.stringify(data), copy, `${name}: untouched`);
  }
  console.log(`  ${swaps} swaps over ${Object.keys(builds).length} builds`);
});
