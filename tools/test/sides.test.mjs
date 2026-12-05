/* Unit tests for wheel sides and brain ports (src/parts/drive.js, D-103, BRAIN-PLAN step 1): a whole side of wheels is one
   brain port and one plug (the Y-cable), lights take no port, and the brain says how many ports it has.
   The goal as he feels it: a 4- or 6-wheel car never fills the brain, decorating never costs a port, and a 5th wheel on
   a side that is plugged in goes on even when the brain is full. And nothing he made changes: old saves and old share
   codes (sides-before.json, made by the game before this change) load the same, and every example robot gets exactly
   the power it got before – except, on purpose, a half-wired side, which now drives on both wheels. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Euler, Quaternion } from 'three/webgpu';
import { PARTS } from '../../src/parts/index.js';
import { buildRobot } from '../../src/parts/build.js';
import { starterRobot } from '../../src/parts/starter.js';
import { sideOf, driveSides, feedsOf, portsOf, plugsOf, linksOf, fillSides, matesOf, isDriveWheel } from '../../src/parts/drive.js';
import { wireRoutes, SPLIT } from '../../src/parts/wires.js';
import { createPorts } from '../../src/gfx/ports.js';
import { tidyFindings } from '../validate.mjs';
import { addPart, addWire, removeWire, removePart, mirrorPart, plugIn, whyNot, refusal, portLimit, freeSockets, swapPart, BRAIN_PORTS } from '../../src/workshop/edit.js';
import { createBench } from '../../src/workshop/bench.js';
import { robotFacts } from '../../src/workshop/facts.js';
import { robotChange } from '../../src/core/diary.js';
import { upgrade } from '../../src/core/save.js';
import { decodeRobot, encodeRobot } from '../../src/core/share.js';
import { createPower, demandOf, needsPower, poweredParts } from '../../src/sim/power.js';
import { createWorld, STEP } from '../../src/sim/world.js';
import { addRobot } from '../../src/sim/robot.js';
import { SQUARE } from '../../src/logic/run.js';
import { BUILDS, POWER_BUILDS } from '../builds.mjs';

const BEFORE = JSON.parse(readFileSync(new URL('./sides-before.json', import.meta.url), 'utf8'));

/**
 * The game before wheel sides, kept as the reference: the parts that need power and have a wire of their own from a
 * source (what an older game – a rollback – sees in a robot).
 */
function oldPowered(robot, wires = robot.wires) {
  const kind = new Map(robot.parts.map(p => [p.n, PARTS.get(p.part)]));
  return new Set(wires.filter(w => kind.get(w.from)?.power === 'source' && kind.get(w.to) && needsPower(kind.get(w.to))).map(w => w.to));
}

/** A part added on socket `socket` of part `on`, plugged in as the build screen does it; it must go on. */
function add(robot, part, on, socket, turn = 0) {
  const added = addPart(robot, { part, on: [on, socket], turn });
  assert.notEqual(added.n, null, `${part} on ${on}:${socket} goes on (${added.why})`);
  return { robot: plugIn(added.robot, [added.n]), n: added.n };
}

/** A build plate on four Hjól with a brain and a battery box on top – nothing wired yet. Wheels 4–7: left, right, left front, right front. */
function plateFour() {
  let robot = { id: 'four', v: 1, name: '', parts: [{ n: 1, part: 'chassis-plate' }], wires: [], lastN: 1 };
  for (const [part, socket] of [['brain', 'top'], ['power-aa', 'top-back'], ['mover-wheel', 'left'], ['mover-wheel', 'right'], ['mover-wheel', 'left-front'], ['mover-wheel', 'right-front']]) {
    const added = addPart(robot, { part, on: [1, socket] });
    assert.notEqual(added.n, null, `${part} goes on`);
    robot = added.robot;
  }
  return robot;
}

/**
 * The decorated two-arm build: a box on four Hjól (2 ports), a power pack, on each of the brain's ears a servo, a
 * short arm, a servo and a claw (4 + 2 ports), and a lamp and an eye screen (no port): the brain's 8 ports, full.
 */
function twoArms() {
  let { robot } = { robot: BUILDS.boxCar() };
  robot = { ...robot, parts: robot.parts.map(p => (p.part === 'power-aa' ? { ...p, part: 'power-pack' } : p)), lastN: 7 };
  let servo;
  ({ robot, n: servo } = add(robot, 'servo-disk', 6, 'left', 3));
  let arm;
  ({ robot, n: arm } = add(robot, 'arm-short', servo, 'horn'));
  let elbow;
  ({ robot, n: elbow } = add(robot, 'servo-disk', arm, 'end'));
  ({ robot } = add(robot, 'claw', elbow, 'disk'));
  const mirrored = mirrorPart(robot, servo);
  assert.equal(mirrored.why, undefined, 'the second arm is the first one mirrored');
  robot = plugIn(mirrored.robot, mirrored.ns);
  ({ robot } = add(robot, 'light', 1, 'top-front-left'));
  ({ robot } = add(robot, 'eye-screen', 6, 'front'));
  return robot;
}

/** Which way a robot's main body faces: its turn round the up axis, in degrees (−180 to 180). */
function heading(bot) {
  const r = bot.main.rotation();
  return new Euler().setFromQuaternion(new Quaternion(r.x, r.y, r.z, r.w), 'YXZ').y * 180 / Math.PI;
}

/** How far a robot has turned from heading `from` to heading `to`, the short way round (degrees). */
const turnBetween = (from, to) => ((to - from + 540) % 360) - 180;

/**
 * Drive a robot in physics with its power model, the way the hall does it: `orders(step)` = [forward, turn] for each
 * step, `until(bot)` stops early. Returns { bot, start (its main body's spot), startHeading, middle (the middle of its
 * wheels at the start), steps, w } (the world still open: dispose it).
 */
async function drive(data, orders, until, most) {
  const w = await createWorld();
  w.addFloor(400, 400);
  const built = buildRobot(data, () => assert.fail('nothing unknown')), bot = addRobot(w, built, { pos: [0, 0.05, 0] });
  const power = createPower(built.robot);
  bot.power(power.gains);
  for (let i = 0; i < 30; i++) { w.step(); bot.remember(); }          // let it settle on its wheels
  const start = { ...bot.main.translation() }, startHeading = heading(bot), middle = { x: 0, z: 0 };
  bot.standing(middle);
  let steps = 0;
  while (steps < most && !until(bot, start)) {
    bot.drive(...orders(steps));
    if (power.step(bot.work)) bot.power(power.gains);
    w.step();
    bot.remember();
    steps++;
  }
  return { bot, start, startHeading, middle, steps, w };
}

// ---- old saves, old codes, the same power ----

test('an old save goes through upgrade() unchanged, byte for byte (per-wheel wires, a half-wired pair, a side on two sources)', () => {
  const saved = JSON.parse(BEFORE.save);
  assert.equal(JSON.stringify(upgrade(JSON.parse(BEFORE.save)).robots), JSON.stringify(saved.robots));
  assert.equal(JSON.stringify(saved.robots), JSON.stringify(Object.values(BEFORE.robots)), 'the fixture holds the robots');
});

test('every example robot gets exactly the power it got before (fully wired sides)', () => {
  const makers = { ...BUILDS, ...POWER_BUILDS };
  assert.deepEqual(Object.keys(BEFORE.gains).filter(name => !makers[name]), [], 'every build measured before is still there (builds added later had no "before")');
  // the power examples were rebuilt when Stórhjól came to draw 1 (D-104): they have more wheels now, so no "before";
  // and the flipper came to want ⚡2 (D-115): on purpose, the flipper cars' flippers get another strength now
  const rebuilt = ['hungryCar', 'fuseCar', 'packCar', 'twoBoxCar', 'flipperCar', 'burstFlipper'];
  for (const [name, gains] of Object.entries(BEFORE.gains).filter(([name]) => !rebuilt.includes(name))) {
    const robot = buildRobot(makers[name](), () => {}).robot, power = createPower(robot);
    for (let i = 0; i < 20; i++) power.step(() => 1);
    assert.deepEqual(power.users.map(u => [u.n, u.gain, u.state]), gains, name);
  }
});

test('a half-wired side now drives on both wheels (the one change on purpose); a side on two sources takes from both', () => {
  const half = BEFORE.robots.halfWired, power = createPower(half);
  power.step(() => 1);
  assert.deepEqual(power.users.map(u => u.state), ['ok', 'ok', 'ok', 'ok'], 'all four wheels work');
  assert.deepEqual([...oldPowered(half)].sort(), [2, 3], 'before, two of them had no power');
  const two = createPower(BEFORE.robots.twoSources);
  assert.deepEqual(two.users.map(u => [u.n, u.from.map(s => s.n).sort()]), [[2, [7, 8]], [3, [7]], [4, [7, 8]], [5, [7]]], 'the left side shares both batteries');
});

test('an old share code still decodes and builds with the same wires', async () => {
  for (const [name, code] of Object.entries(BEFORE.codes)) {
    const robot = await decodeRobot(code);
    assert.deepEqual(robot.wires, BEFORE.robots[name].wires, name);
    assert.deepEqual(buildRobot(robot, () => {}).robot.wires, BEFORE.robots[name].wires, `${name} as built`);
  }
});

test('a new robot\'s code carries a wire to every wheel of a side, so an older game drives it right', async () => {
  let robot = plateFour();
  robot = addWire(robot, 3, 4);                              // Víra: the battery into the left side
  robot = addWire(robot, 3, 5);                              // … and into the right side
  assert.equal(robot.wires.length, 4, 'two plugs = four saved wires');
  const back = await decodeRobot(await encodeRobot(robot));
  assert.deepEqual([...oldPowered(back)].sort(), [4, 5, 6, 7], 'the game before sides powers all four');
  // a wheel put on a side that is plugged in gets its side's wire too
  const built = add(plateFour(), 'mover-wheel', 1, 'top-left');
  const wired = addWire(built.robot, 3, 4);
  assert.deepEqual(wired.wires.filter(w => matesOf(wired, 4).includes(w.to)).length, 3, 'the left side is three wheels on one plug');
  assert.deepEqual([...oldPowered(wired)].sort(), [4, 6, 8], 'the right side has no plug yet');
});

// ---- a side drives ----

test('a plate car on 4 Hjól, plugged with 2 Víra actions, drives 4 squares straight and turns a quarter on the spot', async () => {
  const robot = addWire(addWire(plateFour(), 3, 4), 3, 5);
  const ahead = await drive(robot, () => [1, 0], (bot, start) => Math.hypot(bot.main.translation().x - start.x, bot.main.translation().z - start.z) >= 4 * SQUARE, 8 / STEP);
  const at = ahead.bot.main.translation(), off = Math.atan2(at.x - ahead.start.x, at.z - ahead.start.z) * 180 / Math.PI;
  const turned = heading(ahead.bot) - ahead.startHeading;
  console.log(`  4 squares in ${(ahead.steps * STEP).toFixed(1)} s, ${off.toFixed(2)}° off its line, turned ${turned.toFixed(2)}°`);
  assert.ok(ahead.steps * STEP < 8, 'it gets there');
  assert.ok(Math.abs(off) < 2 && Math.abs(turned) < 2, `straight (${off.toFixed(2)}° off, turned ${turned.toFixed(2)}°)`);
  ahead.w.dispose();
  let spun = 0, last = null;
  /** Add up how far it has turned (step by step, so a whole turn is no trouble); a quarter is enough. */
  const quarter = bot => { const now = heading(bot); spun += last === null ? 0 : turnBetween(last, now); last = now; return spun >= 90; };
  const spin = await drive(robot, () => [0, 1], quarter, 3 / STEP);
  const now = { x: 0, z: 0 };
  spin.bot.standing(now);
  const moved = Math.hypot(now.x - spin.middle.x, now.z - spin.middle.z);
  console.log(`  turning: ${spun.toFixed(0)}° in ${(spin.steps * STEP).toFixed(1)} s, ${moved.toFixed(2)} units from its spot`);
  assert.ok(spun >= 90, `a quarter turn left (${spun.toFixed(0)}°)`);
  assert.ok(moved < SQUARE, `on the spot: the middle of its wheels stays in its square (${moved.toFixed(2)} units; four wheels skid as they turn)`);
  spin.w.dispose();
});

test('pulling the left plug stops both left wheels; one of its saved wires alone does not (the Y-cable)', () => {
  const robot = addWire(addWire(plateFour(), 3, 4), 3, 5), power = createPower(robot);
  const plugs = plugsOf(robot);
  assert.deepEqual(plugs.map(p => [p.from, p.to, p.members, p.wires]), [[3, 4, [4, 6], [0, 1]], [3, 5, [5, 7], [2, 3]]], 'one plug per side');
  const left = new Set(plugs[0].wires);
  power.plug(robot.wires.filter((_, i) => !left.has(i)));
  power.step(() => 1);
  assert.deepEqual(power.users.map(u => [u.n, u.state]), [[4, 'off'], [5, 'ok'], [6, 'off'], [7, 'ok']]);
  power.plug(robot.wires.filter((_, i) => i !== 0));
  power.step(() => 1);
  assert.ok(power.users.every(u => u.state === 'ok'), 'the mate\'s wire still feeds the side');
});

// ---- the limit ----

test('ports: the owner\'s robot is 5, a decorated two-arm build fills 8, a 9th is refused', () => {
  assert.equal(portsOf(BUILDS.armBoxCar()), 5);
  const full = twoArms();
  assert.equal(portsOf(full), 8);
  assert.equal(portLimit(full), 8, 'Heili has 8 ports');
  assert.equal(PARTS.get('brain').ports, 8, 'the brain part says so');
  assert.equal(whyNot(full, ['servo-disk']), 'ports', 'the tray refuses a servo');
  assert.equal(addPart(full, { part: 'servo-disk', on: [1, 'front'] }).why, 'ports', 'and so does the drop');
  assert.equal(whyNot(full, ['light']), null, 'a lamp is always welcome');
  assert.ok(add(full, 'light', 1, 'top-front-right').robot, 'and goes on at 8/8');
});

test('ports: at 8/8 a 5th wheel joins a side and gets its plug; a wheel on a new side (the middle) is refused', () => {
  const full = twoArms();
  assert.equal(whyNot(full, ['mover-wheel']), null, 'the tray gives a wheel: it can join a side');
  const fifth = add(full, 'mover-wheel', 1, 'top-back-left');
  assert.equal(portsOf(fifth.robot), 8, 'still 8 ports');
  assert.ok(fifth.robot.wires.some(w => w.from === 7 && w.to === fifth.n), 'it has its side\'s wire, saved');
  const mirrored = mirrorPart(fifth.robot, fifth.n);
  assert.equal(mirrored.why, undefined, 'its mirror twin joins the right side');
  const middle = addPart(full, { part: 'mover-wheel', on: [1, 'bottom-back'] });
  assert.equal(middle.why, 'ports', 'a wheel on the middle line is a port of its own');
  assert.ok(isDriveWheel(PARTS.get('mover-wheel')), '(the build screen says "Settu hjólið við hin hjólin!" for it)');
  const oneSide = { ...full, parts: full.parts.filter(p => ![3, 5].includes(p.n)), wires: full.wires.filter(w => ![3, 5].includes(w.to)) };
  const filler = addPart(oneSide, { part: 'servo-disk', on: [1, 'front'] }).robot;
  assert.equal(portsOf(filler), 8);
  assert.equal(addPart(filler, { part: 'mover-wheel', on: [1, 'right'] }).why, 'ports', 'a wheel on a side with no wheels yet is a new port');
  assert.notEqual(addPart(filler, { part: 'mover-wheel', on: [1, 'top-back-left'] }).n, null, 'one by the other wheels goes on');
});

test('ports: Ofurheili lifts the limit to 12; swapping back to Heili with 10 in use is refused; a swap keeps every part, number and wire; an over-full robot can still be trimmed', () => {
  const full = twoArms(), brainN = full.parts.find(p => p.part === 'brain').n;
  assert.equal(PARTS.get('brain-super').ports, 12, 'Ofurheili has 12 ports');
  const swapped = swapPart(full, brainN, 'brain-super'), big = swapped.robot;
  assert.deepEqual(swapped.ns, [brainN], 'dropped on Heili, it takes its place');
  assert.deepEqual(big.parts.map(p => [p.n, p.on, p.turn, p.part === 'brain-super' ? 'brain' : p.part]), full.parts.map(p => [p.n, p.on, p.turn, p.part]), 'every part and number stays where it was');
  assert.deepEqual(big.wires, full.wires, 'and every wire');
  assert.equal(portLimit(big), 12);
  assert.equal(whyNot(big, ['servo-disk']), null, 'the tray gives a servo again');
  let more = add(big, 'servo-disk', 1, 'front').robot;
  more = add(more, 'servo-disk', 1, 'bottom-front').robot;
  assert.equal(portsOf(more), 10);
  const back = swapPart(more, brainN, 'brain');
  assert.deepEqual([back.why, back.ns, back.robot], ['ports', [], more], 'Heili can\'t take 10: the swap is refused and nothing changes');
  assert.equal(swapPart(big, brainN, 'brain').why, undefined, '8 fit on Heili');
  let top = more;
  for (const spot of freeSockets(more).filter(f => f.n === 1).slice(0, 2)) top = add(top, 'claw', spot.n, spot.socket).robot;
  assert.equal(portsOf(top), 12, '12 on Ofurheili');
  const spot = freeSockets(top).find(f => f.n === 1);
  assert.equal(addPart(top, { part: 'claw', on: [spot.n, spot.socket] }).why, 'ports', 'a 13th is refused');
  // a friend's over-full robot (from a code): Heili with 10 – it can still be trimmed and given a part with no port
  const over = { ...more, parts: more.parts.map(p => (p.n === brainN ? { ...p, part: 'brain' } : p)) };
  assert.equal(refusal(more, over), 'ports', 'Heili can\'t take 10');
  assert.equal(refusal(over, removePart(over, over.parts.at(-1).n).robot), null, 'taking a part off an over-full robot is fine');
  assert.equal(addPart(over, { part: 'arm-short', on: [1, 'top-back-right'] }).why, undefined, 'and so is a part with no port');
  assert.equal(addPart(over, { part: 'claw', on: [1, 'top-back-right'] }).why, 'ports', 'but not one more port');
  assert.equal(portLimit({ parts: [{ n: 1, part: 'chassis-box' }] }), BRAIN_PORTS, 'no brain yet: 8');
});

// ---- edges ----

test('edges: a middle wheel is its own port, free wheels none, a ready car one, loose wheels on a car one per side', () => {
  assert.equal(portsOf(BUILDS.freeCart()), 0, 'Frjáls hjól have no motor');
  assert.equal(portsOf(BUILDS.car4()), 1, 'the ready 4-wheeler is one part with one motor');
  assert.equal(portsOf(starterRobot()), 3, 'the starter: car, servo, claw');
  assert.equal(portsOf(BUILDS.plateCar()), 2, 'two Hjól and a Kúluhjól');
  const extra = add(add(BUILDS.car4(), 'mover-wheel', 1, 'top-front-left').robot, 'mover-wheel', 1, 'top-front-right').robot;
  assert.equal(portsOf(extra), 3, 'the car + one per side');
  const middle = add(BUILDS.plateCar(), 'mover-wheel', 1, 'top').robot;
  assert.deepEqual(driveSides(middle).map(g => g.members), [[2], [3]], 'the middle wheel is in no side');
  assert.equal(portsOf(middle), 3);
  const head = add(BUILDS.plateCar(), 'mover-wheel', 5, 'top').robot;
  assert.equal(portsOf(head), 3, 'a wheel on the head too');
  assert.deepEqual(['left', 'middle', 'right', 'middle'].map((want, i) => sideOf([1, 0.04, -1, -0.049][i]) === want), [true, true, true, true]);
});

test('edges: a mirrored wired wheel feeds the other side; Tröllahjól + Hjól on one plug draw 2.5', () => {
  const plate = { id: 'p', v: 1, name: '', parts: [{ n: 1, part: 'chassis-plate' }, { n: 2, part: 'brain', on: [1, 'top'], turn: 0 }, { n: 3, part: 'power-pack', on: [1, 'top-back'], turn: 0 }], wires: [], lastN: 3 };
  const one = add(plate, 'mover-wheel', 1, 'left');
  const mirrored = mirrorPart(one.robot, one.n);
  assert.ok(poweredParts(mirrored.robot).has(mirrored.ns[0]), 'the copy has power');
  assert.deepEqual(driveSides(mirrored.robot).map(g => g.side), ['left', 'right']);
  let mixed = addPart(plate, { part: 'mover-wheel-monster', on: [1, 'left'] }).robot;
  mixed = addPart(mixed, { part: 'mover-wheel', on: [1, 'left-front'] }).robot;
  mixed = addWire(mixed, 3, 4);
  assert.equal(mixed.wires.length, 2, 'one plug, a wire to each');
  assert.equal(demandOf(mixed).sources[0].need, 2.5, 'two motors on a Y-cable draw both');
});

test('wires: laid or pulled on a side, a plug is the whole side; taking one wheel off keeps its mate plugged', () => {
  const robot = addWire(plateFour(), 3, 6);                  // into the left side through its front wheel
  assert.deepEqual(robot.wires, [{ from: 3, to: 6 }, { from: 3, to: 4 }]);
  assert.equal(addWire(robot, 3, 4), robot, 'already plugged');
  assert.deepEqual(removeWire(robot, 3, 4).wires, [], 'pulled out: both wires');
  const off = removePart(robot, 4).robot;
  assert.deepEqual(off.wires, [{ from: 3, to: 6 }], 'its mate keeps its own wire');
  assert.ok(poweredParts(off).has(6));
});

test('fillSides only writes down what the Y-cable already feeds: never removes, never changes power, and asks the gate', () => {
  const half = BEFORE.robots.halfWired, filled = fillSides(half);
  assert.deepEqual(filled.wires.slice(0, half.wires.length), half.wires, 'the old wires stay, first and the same');
  assert.deepEqual(filled.wires.slice(half.wires.length), [{ from: 7, to: 4 }, { from: 7, to: 5 }]);
  assert.deepEqual([...poweredParts(filled)].sort(), [...poweredParts(half)].sort());
  assert.equal(fillSides(filled), filled, 'nothing missing: the same robot');
  assert.equal(fillSides(half, () => false), half, 'the gate says no: nothing');
  assert.deepEqual(feedsOf(half).length, 4);
});

test('the bench keeps a half-wired robot filled after his next change; undo gives the old one back', () => {
  const game = { state: { robots: [structuredClone(BEFORE.robots.halfWired)] }, persist() {} };
  const bench = createBench({ game, shop: /** @type {any} */ ({ showRobot: r => buildRobot(r, () => {}), assemble: () => null }), calm: () => true });
  bench.show();
  const before = bench.robot, spot = freeSockets(before).find(f => f.n === 1 && f.socket === 'top-front-left');
  bench.change(addPart(before, { part: 'arm-short', on: [spot.n, spot.socket] }).robot);
  assert.equal(bench.robot.wires.length, 4, 'the half-wired pair is filled');
  assert.ok(bench.undo());
  assert.deepEqual(bench.robot.wires, before.wires);
});

test('facts and the diary count plugs, not saved wires', () => {
  const robot = BUILDS.boxCar();
  assert.equal(robotFacts(buildRobot(robot, () => {})).wires, 2, 'two sides, two plugs');
  const bare = { ...robot, wires: [] };
  assert.deepEqual(robotChange(bare, addWire(bare, 7, 2)), [['wire', '', 1]], 'one plug = one wire made');
  assert.deepEqual(robotChange(robot, removeWire(robot, 7, 4)), [['wireOff', '', 1]]);
});

// ---- what he sees (BRAIN-PLAN step 2) ----

test('the cables drawn: one per plug and a Y-cable link to each other wheel of a side – there unplugged too, never doubled', () => {
  const routes = robot => wireRoutes(buildRobot(robot, () => {})).map(r => [r.link ? 'link' : 'plug', r.from, r.to, r.wires]);
  const car = BUILDS.boxCar();                               // a box on four Hjól (2, 4 left; 3, 5 right), the battery 7
  assert.deepEqual(routes(car), [['plug', 7, 2, [0, 2]], ['plug', 7, 3, [1, 3]], ['link', 2, 4, []], ['link', 3, 5, []]],
    'a plug per side, into its first wheel, and a link from there to the other one');
  assert.deepEqual(routes({ ...car, wires: [] }), [['link', 2, 4, []], ['link', 3, 5, []]], 'unplugged: the links are still there (the game fitted them)');
  const two = add(car, 'power-aa', 1, 'front');               // a second battery, into the left side too
  const both = addWire(two.robot, two.n, 4);
  assert.deepEqual(routes(both).filter(r => r[0] === 'link'), [['link', 2, 4, []], ['link', 3, 5, []]], 'two batteries on a side: still one link');
  assert.equal(plugsOf(both).filter(p => p.to === 2).length, 2, '… and two plugs into its plug wheel');
  assert.deepEqual(linksOf(plateFour()), [{ from: 4, to: 6 }, { from: 5, to: 7 }]);
  const six = add(add(plateFour(), 'mover-wheel', 1, 'top-left').robot, 'mover-wheel', 1, 'top-right').robot;
  assert.deepEqual(linksOf(six), [{ from: 4, to: 6 }, { from: 4, to: 8 }, { from: 5, to: 7 }, { from: 5, to: 9 }], 'three wheels a side: two links each');
});

test("a link leaves the splitter on the back of its side's plug and runs tidily to its wheel; the battery's cable leaves the same way", () => {
  for (const robot of [BUILDS.boxCar(), BUILDS.armBoxCar(), BUILDS.partyCar(), addWire(addWire(plateFour(), 3, 4), 3, 5)]) {
    const built = buildRobot(robot, () => {});
    assert.deepEqual(tidyFindings(built), [], robot.id);
    for (const link of wireRoutes(built).filter(r => r.link)) {
      const first = link.segments[0].points, last = link.segments.at(-1).points;
      assert.ok(first[0].equals(link.source.pos) && last.at(-1).equals(link.plug.pos), `${robot.id} link ${link.from}→${link.to} runs port to port`);
      assert.ok(first[1].distanceTo(link.source.pos) > SPLIT, 'straight out through the splitter first');
      const feed = wireRoutes(built).find(r => !r.link && r.to === link.from);
      if (feed) assert.ok(feed.segments.at(-1).points.at(-2).distanceTo(link.source.pos) > SPLIT, "the battery's cable comes in through it too");
    }
  }
});

test("Víra's port rings: one per side, on its plug wheel, for every wheel of it; the other wheels get a small linked marker", () => {
  const ports = createPorts(buildRobot(BUILDS.boxCar(), () => {}));
  assert.deepEqual(ports.list.map(p => [p.n, p.kind, p.members]), [[2, 'in', [2, 4]], [3, 'in', [3, 5]], [7, 'out', [7]]]);
  const sizes = ports.objects.map(g => +g.scale.x.toFixed(2));
  assert.deepEqual(sizes.toSorted(), [0.55, 0.55, 1, 1, 1], "the two linked wheels' markers are small");
});
