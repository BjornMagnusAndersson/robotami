/* Throwing with the Kastari (src/sim/throw.js, the part in src/parts/tool.js, the throwing corner in LAYOUT.throwing of
   src/scenes/hall.js), with real physics in Node – the way a child plays it:
   - the robot starts with a ball in the cup; one press throws it about 6–9 squares ahead, nearly straight, and the robot
     stays on its wheels; the same throw lands in the same place every time; from the start pad it lights the ring ahead;
   - a stronger source (the ⚡3 lightning pack: turbo) throws further, an empty cup swings dry and then takes the next
     ball lying near it;
   - aimed by eye – turned a little off, standing a square nearer or further – a throw still lands in a floor ring and
     lights it; a throw clearly off misses; a ball dropped into a bin lights the bin;
   - at the rack an empty cup takes a ball (it hops in), and the next ball rolls down to the front; a ball lying still
     away from the rack comes home after a while;
   - weird builds work: two Kastarar throw two balls with one press, one turned round throws backwards, a Kastari with
     its wire pulled does nothing – and nothing goes wild. Run: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { buildRobot } from '../../src/parts/build.js';
import { createWorld, STEP } from '../../src/sim/world.js';
import { addRobot, clearSpot } from '../../src/sim/robot.js';
import { addToys } from '../../src/sim/toys.js';
import { createPower } from '../../src/sim/power.js';
import { createThrowers, createRange, THROW } from '../../src/sim/throw.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { BUILDS, POWER_BUILDS } from '../builds.mjs';
import { EXAMPLES } from '../../src/learn/stage.js';

const SECOND = Math.round(1 / STEP);
const BALLS = LAYOUT.toys.filter(t => t.kind === 'throwBall');
const { rings, bins, rack } = LAYOUT.throwing;

/**
 * The hall's fixed shapes with only its throwing balls (in the rack), and `robot` standing at [x, z] facing yaw (0 = +Z,
 * π = −Z, the way the start pad faces), loaded (as the hall starts it; loaded: false – its cups empty). unplug = the
 * Kastari's wire pulled, share = a sharing lesson's bins ({ keep, home }: createRange). Returns { w, bot, built, toys, arms, range,
 * built, hits, events, landed (where thrown balls came down), step(press), run(seconds) }.
 */
async function hall(robot, [x, z], yaw = Math.PI, { unplug = false, loaded = true, share = undefined } = {}) {
  const w = await createWorld();
  w.addStatics(LAYOUT.statics);
  const data = unplug ? { ...robot, wires: robot.wires.filter(wire => robot.parts.find(p => p.n === wire.to)?.part !== 'thrower') } : robot;
  const built = buildRobot(data, () => {});
  const bot = addRobot(w, built, { pos: clearSpot(built, { pos: [x, 0.05, z], yaw, area: 25 }, LAYOUT.statics), yaw });   // (clear of the rack, as the hall puts it down)
  const toys = addToys(w, BALLS, LAYOUT.goal, () => {});
  const power = createPower(built.robot);
  bot.power(power.gains);
  const throwers = createThrowers(w, bot, built, toys.list, () => false), range = createRange(LAYOUT.throwing, toys.list, () => false, throwers.byCup, share);
  const hits = [], events = [], landed = [];
  /** One physics step, as the test drive takes it; press = the throw button goes down. */
  const step = (press = false) => {
    if (power.step(bot.work)) bot.power(power.gains);
    w.step();
    bot.remember();
    for (const e of throwers.step(press)) { events.push({ ...e }); if (e.kind === 'release') range.thrown(e.ball); }
    toys.step(0);
    hits.push(...range.step().map(h => ({ ...h })));
    landed.push(...range.landed.map(l => ({ ...l })));
  };
  /** Run `seconds` of physics with no button. */
  const run = seconds => { for (let i = 0; i < seconds * SECOND; i++) step(); };
  run(0.5);
  if (loaded) throwers.fill();
  run(0.5);
  return { w, bot, built, toys, arms: throwers.arms, throwers, range, hits, events, landed, step, run };
}

/**
 * Throw once (a press) and follow toy i (the ball in the first cup) to where it first touches the floor: { x, z }, and
 * the robot's least uprightness on the way (1 = upright).
 */
function throwOnce(h, i = h.arms[0].ball) {
  const ball = h.toys.list[i].body;
  let landed = null, up = 1;
  h.step(true);
  for (let k = 0; k < 4 * SECOND && !landed; k++) {
    h.step();
    const p = ball.translation(), r = h.bot.main.rotation();
    up = Math.min(up, 1 - 2 * (r.x * r.x + r.z * r.z));
    if (k > 5 && p.y < BALLS[0].shape.r + 0.1) landed = { x: p.x, z: p.z };
  }
  return { ...landed, up };
}

test('one press throws the ball in the cup 6–9 squares ahead, nearly straight; the robot stays on its wheels; the same throw lands in the same place', async () => {
  const at = [0, 0];
  const first = await hall(BUILDS.throwerCar(), at);
  assert.equal(first.arms.length, 1);
  assert.ok(first.arms[0].ball >= 0 && first.arms[0].held, 'it starts with a ball in the cup');
  const a = throwOnce(first);
  const far = at[1] - a.z;
  console.log(`  a throw from the head: ${(far / 2).toFixed(1)} squares ahead, ${a.x.toFixed(2)} to the side, robot at least ${a.up.toFixed(2)} upright`);
  assert.ok(far > 12 && far < 18, `lands ${far.toFixed(1)} units ahead`);
  assert.ok(Math.abs(a.x) < 0.5, `nearly straight (${a.x.toFixed(2)})`);
  assert.ok(a.up > 0.95, 'the robot stays on its wheels');
  first.run(2);
  assert.equal(first.arms[0].phase, 'rest', 'the arm is back at rest');
  assert.ok(!first.bot.isWild());
  const again = await hall(BUILDS.throwerCar(), at), b = throwOnce(again);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 1e-6, 'the same throw lands in the same place');
  for (const h of [first, again]) h.w.dispose();
});

test('a stronger source throws further (turbo); an empty cup swings dry, then takes a ball lying near it', async () => {
  const strong = { ...POWER_BUILDS.lightningCar(), parts: [...POWER_BUILDS.lightningCar().parts, { n: 7, part: 'thrower', on: [2, 'top'], turn: 0 }] };
  strong.wires = [...strong.wires, { from: 3, to: 7 }];
  const plain = await hall(BUILDS.throwerCar(), [0, 0]), turbo = await hall(strong, [0, 0]);
  const near = -throwOnce(plain).z, far = -throwOnce(turbo).z;
  console.log(`  battery box ${(near / 2).toFixed(1)} squares, lightning pack ${(far / 2).toFixed(1)} squares`);
  assert.ok(far > near + 2, `the lightning pack throws further (${far.toFixed(1)} against ${near.toFixed(1)})`);
  // now the cup is empty: a press swings the arm dry and it comes back to rest
  plain.run(1.5);
  assert.equal(plain.arms[0].ball, -1, 'the thrown ball lies far away');
  plain.step(true);
  assert.equal(plain.events.at(-1).kind, 'throw');
  assert.equal(plain.events.at(-1).ball, -1, 'a dry throw');
  plain.run(1.5);
  assert.equal(plain.arms[0].phase, 'rest');
  // a ball put down behind it, by the cup, hops in
  const spare = plain.toys.list.find(t => !t.riding && !t.away && t.body.translation().z > -5 && t.body.translation().z < 5) ?? plain.toys.list.findLast(t => !t.riding && !t.away);
  const seat = plain.arms[0].at;
  spare.body.setTranslation({ x: seat.x + 1.5, y: 0.4, z: seat.z + 0.5 }, true);
  plain.run(1.5);
  assert.ok(plain.arms[0].held && plain.toys.list[plain.arms[0].ball] === spare, 'a ball lying by the empty cup hops in');
  for (const h of [plain, turbo]) h.w.dispose();
});

test('his very first throw, from the start pad as the hall opens, lights the ring straight ahead', async () => {
  const h = await hall(BUILDS.throwerCar(), [LAYOUT.spawn.pos[0], LAYOUT.spawn.pos[2]]);
  throwOnce(h);
  h.run(0.5);
  assert.deepEqual(h.hits.map(hit => [hit.kind, hit.i]), [['ring', 1]]);
  h.w.dispose();
});

test('aimed by eye – a little turned, a square nearer or further – a throw still lights the floor ring; clearly off, it misses', async () => {
  const probe = await hall(BUILDS.throwerCar(), [0, 0]), reach = -throwOnce(probe).z;
  probe.w.dispose();
  const [rx, rz] = rings[0].at;
  /** Throw from `back` units behind the ring's middle (towards +Z), turned `off` radians; returns the rings it hit. */
  const from = async (back, off) => {
    const h = await hall(BUILDS.throwerCar(), [rx, rz + back], Math.PI + off), at = throwOnce(h);
    console.log(`  ${back.toFixed(1)} back, turned ${off}: lands ${Math.hypot(at.x - rx, at.z - rz).toFixed(2)} from the ring's middle`);
    h.run(0.5);
    h.w.dispose();
    return h.hits.filter(hit => hit.kind === 'ring').map(hit => hit.i);
  };
  for (const [back, off] of [[reach, 0], [reach - 1.5, 0.08], [reach + 1.5, -0.08], [reach, 0.12]]) {
    assert.deepEqual(await from(back, off), [0], `${back.toFixed(1)} units back, turned ${off}: the ring lights`);
  }
  assert.deepEqual(await from(reach, 0.6), [], 'turned far off: no ring');
});

test('a ball thrown into a bin from about a throw away lights it; one dropped in lights it once and stays in', async () => {
  const probe = await hall(BUILDS.throwerCar(), [0, 0]), reach = -throwOnce(probe).z;
  probe.w.dispose();
  const [x, z] = bins[0].at, thrown = await hall(BUILDS.throwerCar(), [x, z + reach]);
  throwOnce(thrown);
  thrown.run(1);
  assert.deepEqual(thrown.hits.map(hit => [hit.kind, hit.i]), [['bin', 0]], 'the bin lights');
  thrown.w.dispose();
  const h = await hall(BUILDS.throwerCar(), [0, 0]);
  const [bx, bz] = bins[1].at, ball = h.toys.list.find(t => !t.riding);
  ball.body.setTranslation({ x: bx + 0.2, y: 4, z: bz - 0.1 }, true);
  ball.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  h.run(3);
  assert.deepEqual(h.hits, [{ kind: 'bin', i: 1, ball: h.toys.list.indexOf(ball) }]);
  const p = ball.body.translation();
  assert.ok(Math.hypot(p.x - bx, p.z - bz) < bins[1].r, 'it stays in the bin');
  h.w.dispose();
});

test('the bins of a sharing lesson keep their balls and count them; the others send theirs to the heap by the robot like the rest', async () => {
  const heap = [-2.3, 2.6, -3.9], h = await hall(BUILDS.throwerCar(), [0, 0], Math.PI, { share: { keep: [0], home: heap } });
  const [a, b] = h.toys.list.filter(t => !t.riding);
  a.body.setTranslation({ x: bins[0].at[0], y: 4, z: bins[0].at[1] }, true);
  b.body.setTranslation({ x: bins[1].at[0], y: 4, z: bins[1].at[1] }, true);
  h.run(2);
  assert.deepEqual(h.range.inBins, [1, 1, 0], 'one in each, counted');
  h.run(THROW.home * STEP + 2);
  assert.deepEqual(h.range.inBins, [1, 0, 0], 'the kept bin still holds its ball; the other one went home');
  const p = b.body.translation();
  assert.ok(Math.abs(p.x - heap[0]) < 3 && Math.abs(p.z - heap[2]) < 3, `it came home to the heap by the robot (${p.x.toFixed(1)}, ${p.z.toFixed(1)}), not to the rack`);
  h.w.dispose();
  const plain = await hall(BUILDS.throwerCar(), [0, 0]), ball = plain.toys.list.find(t => !t.riding);
  ball.body.setTranslation({ x: bins[0].at[0], y: 4, z: bins[0].at[1] }, true);
  plain.run(THROW.home * STEP + 3);
  assert.deepEqual(plain.range.inBins, [0, 0, 0], 'free play: a ball in a bin goes home like any other');
  plain.w.dispose();
});

test('at the rack an empty cup takes a ball, and the next rolls down to the front; a ball left lying comes home', async () => {
  // the robot pulls up beside the rack's front end, facing the back wall, its cup empty: the front ball hops in
  const h = await hall(BUILDS.throwerCar(), [rack.x - 2.6, rack.z[0] + 0.5], Math.PI, { loaded: false });
  assert.ok(h.arms[0].held, 'a ball from the rack hopped into the cup');
  assert.equal(h.arms[0].ball, 0, 'the one at the front');
  h.run(2);
  const front = Math.max(...h.toys.list.filter(t => !t.riding).map(t => t.body.translation().z));
  assert.ok(front > rack.z[0] - 0.7, `the next ball has rolled down to the rack's front (z ${front.toFixed(2)})`);
  // a ball lying still on the floor far from the rack comes home after a while
  const lost = h.toys.list.find(t => !t.riding);
  lost.body.setTranslation({ x: -10, y: 0.4, z: 0 }, true);
  h.run(THROW.home * STEP + 2);
  const p = lost.body.translation();
  assert.ok(p.x > rack.min[0] && p.x < rack.max[0] && p.z > rack.min[1] && p.z < rack.max[1], `it is back in the rack (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
  assert.ok(h.range.homed >= 1);
  h.w.dispose();
});

test('weird builds: two Kastarar throw two balls with one press, one turned round throws backwards, an unplugged one does nothing', async () => {
  const twin = await hall(BUILDS.twinThrower(), [0, 0]);
  assert.equal(twin.arms.length, 2);
  assert.ok(twin.arms.every(a => a.held), 'both start loaded');
  twin.step(true);
  twin.run(3);
  assert.equal(twin.events.filter(e => e.kind === 'release').length, 2, 'one press, two balls');
  assert.ok(!twin.bot.isWild());
  const back = await hall(BUILDS.backThrower(), [0, 0]), landed = throwOnce(back);
  assert.ok(landed.z > 8, `turned round on the head it throws backwards (z ${landed.z.toFixed(1)})`);
  const dead = await hall(BUILDS.throwerCar(), [0, 0], Math.PI, { unplug: true });
  dead.step(true);
  dead.run(1);
  assert.deepEqual(dead.events.filter(e => e.kind !== 'load'), [], 'no power: no throw');
  assert.ok(dead.arms[0].held, 'the ball stays in its cup');
  for (const h of [twin, back, dead]) h.w.dispose();
});

test('where a thrown ball comes down is told once, with the ring it came down in; a ball lying by the cup waits there for its turn instead of going home', async () => {
  const h = await hall(BUILDS.throwerCar(), [LAYOUT.spawn.pos[0], LAYOUT.spawn.pos[2]]);
  const thrown = h.arms[0].ball;
  throwOnce(h);
  h.run(1);
  assert.equal(h.landed.length, 1, 'told once');
  assert.ok(h.landed[0].ball === thrown && h.landed[0].ring === 1, 'the ring straight ahead of the pad');
  assert.ok(!h.range.flying(thrown), 'it flies no more');
  // a ball laid beside the empty cup hops in; another laid by the full cup lies there – past the time it would go home
  const [a, b] = h.toys.list.filter((t, i) => i !== thrown && !t.riding);
  const seat = h.arms[0].at;
  a.body.setTranslation({ x: seat.x + 2, y: 0.4, z: seat.z + 1 }, true);
  h.run(1.5);
  assert.ok(h.arms[0].held && h.toys.list[h.arms[0].ball] === a, 'the first hops into the empty cup');
  b.body.setTranslation({ x: seat.x + 2.5, y: 0.4, z: seat.z + 2 }, true);
  h.run(THROW.home * STEP + 2);
  const p = b.body.translation();
  assert.ok(Math.hypot(p.x - seat.x, p.z - seat.z) < THROW.reach, 'the other still lies by the robot, waiting');
  h.w.dispose();
});

test('after a throw empties its cup the robot stays where it is: no creeping, and it falls asleep (B-066 left)', async () => {
  const h = await hall(EXAMPLES.thrower(), [LAYOUT.spawn.pos[0], LAYOUT.spawn.pos[2]]);
  throwOnce(h);
  h.run(6);                                    // (it settles: asleep about 3 seconds after the arm rests)
  const at = { ...h.bot.main.translation() };
  h.run(5);
  const p = h.bot.main.translation(), crept = Math.hypot(p.x - at.x, p.z - at.z);
  console.log(`  after the throw it crept ${crept.toFixed(4)} units in 5 s`);
  assert.ok(crept < 0.05, `it stays put (crept ${crept.toFixed(4)} units)`);
  assert.ok(h.bot.main.isSleeping(), 'and falls asleep');
  h.w.dispose();
});

test('a robot put to sleep while the ball in its cup is still awake stays on the floor, and wakes for a throw (the sharing lesson, 12 throws in)', async () => {
  // the robot sleeps after it has stood still a while (src/sim/robot.js park), whatever its ball is doing – a ball fastened
  // a moment ago is still awake. Awake on a joint to a sleeping arm, it pulled the robot through the floor and flung it
  const h = await hall(EXAMPLES.thrower(), [LAYOUT.spawn.pos[0], LAYOUT.spawn.pos[2]], Math.PI, { loaded: false });
  h.throwers.fill();
  for (let i = 0; i < 20; i++) h.step();                    // (the ball was put in a third of a second ago)
  const floor = h.bot.main.translation().y, ball = h.toys.list[h.arms[0].ball].body;
  for (const b of h.built.bodies) h.bot.body(b.key).sleep();
  assert.equal(ball.isSleeping(), false, 'the ball is still awake');
  let lowest = Infinity, highest = -Infinity;
  for (let i = 0; i < 2 * SECOND; i++) {
    h.step();
    const y = h.bot.main.translation().y;
    lowest = Math.min(lowest, y); highest = Math.max(highest, y);
  }
  assert.ok(lowest > floor - 0.05 && highest < floor + 0.05, `the robot stays on the floor (from ${(lowest - floor).toFixed(2)} to ${(highest - floor).toFixed(2)})`);
  throwOnce(h);
  assert.ok(h.events.some(e => e.kind === 'release'), 'and a press still throws the ball');
  h.w.dispose();
});
