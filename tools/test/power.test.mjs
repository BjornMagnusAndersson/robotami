/* The power model (src/sim/power.js) and what it does to robots in physics:
   - pure: capacity (sag, the fuse that rests and comes back), energy (runs down, is tired – a crawl, fills up while
     nothing is asked, "start again"; how many minutes a battery box and a power pack last), strength (too weak, fine,
     too strong: turbo while it warms, then it runs hot and cools a moment), two sources sharing, a solar cell in light
     and shade, the burst block, unplugged wires, the same steps twice;
   - in physics (D-064: the lessons' jobs can be done): the starter drives about 4 minutes on its battery box, then
     crawls, and a few seconds of standing still bring it back (D-076); too many motors on one battery box drive
     visibly slower, and a power pack or a second battery fixes it; the lightning pack on the starter's wheels is
     turbo, then runs hot, cools, and works again; a flipper flips a crate on the battery box and on the burst block,
     which then needs a rest;
   - the starter robot and every example robot (tools/builds.mjs) work on their own source without sagging (a battery
     box; the strong arm's Kraftservó wants the Hleðslupakki). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PARTS } from '../../src/parts/index.js';
import { starterRobot } from '../../src/parts/starter.js';
import { buildRobot } from '../../src/parts/build.js';
import { createWorld, STEP } from '../../src/sim/world.js';
import { addRobot } from '../../src/sim/robot.js';
import { createLimbs } from '../../src/sim/limbs.js';
import { createBoosters } from '../../src/sim/boost.js';
import { createPower, heatOf, needsBattery, POWER } from '../../src/sim/power.js';
import { newRobot } from '../../src/workshop/garage.js';
import { addPart, swapPart, fitGift } from '../../src/workshop/edit.js';
import { BUILDS, POWER_BUILDS } from '../builds.mjs';
import { ROBOTS } from './robots.mjs';

/** A robot for the model alone: `sources` and `users` are part ids (numbered 1, 2 … in that order), wires = [from, to] pairs. */
const robotOf = (sources, users, wires) => ({
  id: 't', v: 1, name: '',
  parts: [...sources, ...users].map((part, i) => ({ n: i + 1, part })),
  wires: wires.map(([from, to]) => ({ from, to })),
});

/** Step a model `steps` times with every part in `busy` (part numbers) working fully; returns the events' kinds, in order. */
function run(power, steps, busy = []) {
  const kinds = [];
  for (let i = 0; i < steps; i++) {
    power.step(n => (busy.includes(n) ? 1 : 0));
    kinds.push(...power.events.map(e => `${e.kind} ${e.n}`));
  }
  return kinds;
}

const AA = PARTS.get('power-aa');

test('capacity: within it everything works fully; over it everything on that source sags; nothing asked, nothing sags', () => {
  // a battery box (5) feeding a 4-wheeler (3) and two 3-wheelers' motors (2 + 2)
  const power = createPower(robotOf(['power-aa'], ['chassis-car4', 'chassis-car3', 'chassis-car3'], [[1, 2], [1, 3], [1, 4]]));
  assert.deepEqual([...power.gains.values()], [1, 1, 1], 'standing still: ready');
  run(power, 5, [2, 3]);
  assert.equal(power.sources[0].load, 5, '3 + 2 = 5: all it can give');
  assert.deepEqual(power.users.map(u => u.state), ['ok', 'ok', 'ok']);
  run(power, 5, [3, 4, 2].slice(0, 2));
  run(power, 1, [2]);
  assert.deepEqual([...power.gains.values()], [1, 1, 1]);
  // 2 + 2 + (half of 3) = 5.5: over → every part on it sags by the same share, (5 / 5.5)²
  power.step(n => (n === 2 ? 0.5 : 1));
  const share = (5 / 5.5) ** POWER.sag;
  assert.deepEqual(power.users.map(u => u.state), ['sag', 'sag', 'sag']);
  for (const gain of power.gains.values()) assert.ok(Math.abs(gain - share) < 1e-9, `gain ${gain}`);
  assert.equal(run(power, 600, []).length, 0, 'at rest nothing happens');
  assert.deepEqual([...power.gains.values()], [1, 1, 1], 'and it is ready again');
});

test('capacity: far over it for half a second the fuse rests, for three seconds, and comes back by itself', () => {
  const power = createPower(robotOf(['power-aa'], ['chassis-car4', 'flipper', 'flipper', 'servo-disk'], [[1, 2], [1, 3], [1, 4], [1, 5]]));
  const all = [2, 3, 4, 5];                                // 3 + 2 + 2 + 1 = 8 > 1.5 × 5
  assert.deepEqual(run(power, POWER.tripTicks - 1, all), [], 'a short spike trips nothing');
  assert.ok(power.gains.get(2) > 0 && power.gains.get(2) < 0.5, 'it sags hard meanwhile');
  run(power, 3, []);
  assert.deepEqual(run(power, POWER.tripTicks - 1, all), [], 'the count starts again after a pause');
  assert.deepEqual(run(power, 1, all), ['trip 1']);
  assert.deepEqual([...power.gains.values()], [0, 0, 0, 0], 'nothing on it works');
  assert.deepEqual(power.users.map(u => u.state), ['rest', 'rest', 'rest', 'rest']);
  assert.equal(power.sources[0].rest, POWER.rest);
  assert.deepEqual(run(power, POWER.rest - 1, all), [], 'holding the buttons changes nothing while it rests');
  assert.deepEqual(run(power, 1, all), ['back 1']);
  assert.ok(power.gains.get(2) > 0, 'it works again');
  assert.deepEqual(run(power, POWER.tripTicks, all).slice(-1), ['trip 1'], 'still far too much: it trips again');
  // a power pack (8) carries the same robot
  const pack = createPower(robotOf(['power-pack'], ['chassis-car4', 'flipper', 'flipper', 'servo-disk'], [[1, 2], [1, 3], [1, 4], [1, 5]]));
  assert.deepEqual(run(pack, 600, all), []);
  assert.deepEqual([...pack.gains.values()], [1, 1, 1, 1]);
});

test('energy: a source runs down while its parts work, is tired when empty (they crawl), fills up while nothing is asked and is fresh again; "start again" fills it', () => {
  const power = createPower(robotOf(['power-aa'], ['chassis-car3'], [[1, 2]])), s = power.sources[0];
  const lasts = AA.energy * POWER.orka / 2;                // steps of full driving (2 bolts): 4 minutes
  assert.equal(lasts, 4 * 60 * 60);
  assert.deepEqual(run(power, lasts - 1, [2]), []);
  assert.ok(s.left > 0 && s.left <= 2 && power.gains.get(2) === 1, 'it works fully to the last drop');
  assert.deepEqual(run(power, 1, [2]), ['empty 1']);
  assert.equal(power.gains.get(2), POWER.tired, 'empty: the car crawls at a quarter of its speed');
  assert.equal(power.users[0].state, 'tired');
  assert.ok(s.live && s.tired, 'the battery still gives a trickle');
  // tired, it never fills while he holds the button: a minute of crawling changes nothing
  assert.deepEqual(run(power, 3600, [2]), []);
  assert.equal(s.left, 0);
  assert.equal(power.gains.get(2), POWER.tired);
  // standing still it fills up and is fresh again with a tenth: 0.1 × 30 s = 3 s
  const nap = POWER.wake * AA.refill * 60;
  assert.equal(nap, 180);
  assert.deepEqual(run(power, nap - 1, []), []);
  assert.deepEqual(run(power, 1, []), ['awake 1']);
  run(power, 1, [2]);
  assert.equal(power.gains.get(2), 1, 'and drives on at full speed');
  assert.equal(power.users[0].state, 'ok');
  // resting fills it all the way (and never past full); working stops the filling
  run(power, AA.refill * 60, []);
  assert.equal(s.left, s.full);
  run(power, 100, [2]);
  assert.equal(s.left, s.full - 200);
  // "start again": full at once, even from empty
  run(power, lasts, [2]);
  assert.ok(s.tired);
  power.reset();
  run(power, 1, [2]);
  assert.ok(s.live && !s.tired && s.left === s.full - 2 && power.gains.get(2) === 1);
});

test('energy: a big build (4-wheeler + servo, 4 bolts) lasts 2 minutes on the battery box and twice that on the power pack', () => {
  /** Minutes until the source runs empty with every part working fully. */
  const minutes = source => {
    const power = createPower(robotOf([source], ['chassis-car4', 'servo-disk'], [[1, 2], [1, 3]]));
    for (let i = 1; i < 60 * 60 * 10; i++) {
      power.step(() => 1);
      if (power.events.some(e => e.kind === 'empty')) return i / 3600;
    }
    return Infinity;
  };
  assert.equal(minutes('power-aa'), 2);
  assert.equal(minutes('power-pack'), 4);
});

test('strength: too weak a source → the part works weakly; the same or one step stronger → fully', () => {
  for (const [source, gain, state] of [['power-aa', 0.5, 'weak'], ['power-pack', 1, 'ok'], ['power-lightning', 1, 'ok']]) {
    const power = createPower(robotOf([source], ['servo-strong'], [[1, 2]]));   // the Kraftservó wants ⚡⚡
    run(power, 200, [2]);
    assert.equal(power.gains.get(2), gain, source);
    assert.equal(power.users[0].state, state, source);
  }
  // every part of the catalogue that uses power works fully on the power pack, and on the battery box unless it wants ⚡⚡
  for (const def of PARTS.all().filter(d => d.port && d.power !== 'source')) {
    for (const source of ['power-aa', 'power-pack']) {
      const power = createPower(robotOf([source], [def.id], [[1, 2]]));
      run(power, 200, [2]);
      assert.equal(power.gains.get(2), Math.min(1, PARTS.get(source).level / (def.level ?? 1)), `${def.id} on ${source}`);
    }
  }
});

test('strength: two steps too strong is turbo while it warms up, then it runs hot and cools for 2 s – and then it works again; short uses never overheat', () => {
  const power = createPower(robotOf(['power-lightning'], ['servo-disk'], [[1, 2]])), u = power.users[0];
  assert.equal(u.state, 'hot');
  assert.equal(heatOf(u), 0, 'cold at first');
  assert.deepEqual(run(power, POWER.heat / 2, [2]), []);
  assert.equal(heatOf(u), 0.5, 'warming up while it works');
  assert.deepEqual(run(power, POWER.heat / 2 - 1, [2]), []);
  assert.equal(power.gains.get(2), POWER.turbo, 'turbo while it lasts');
  assert.deepEqual(run(power, 1, [2]), ['overheat 2']);
  assert.equal(power.gains.get(2), 0);
  assert.equal(heatOf(u), 1, 'as hot as it gets');
  assert.equal(POWER.cool, 120);
  assert.deepEqual(run(power, POWER.cool / 2, [2]), []);
  assert.equal(heatOf(u), 0.5, 'cooling down');
  assert.deepEqual(run(power, POWER.cool / 2 - 1, [2]), [], 'it cools for 2 s');
  assert.equal(u.state, 'rest');
  assert.deepEqual(run(power, 1, [2]), ['cooled 2']);
  assert.equal(power.gains.get(2), POWER.turbo, 'and works again');
  assert.equal(heatOf(u), 1 / POWER.heat, 'from cold');
  // half a second on, half a second off: it cools in between and never overheats
  power.reset();
  const kinds = [];
  for (let i = 0; i < 20; i++) kinds.push(...run(power, 30, [2]), ...run(power, 30, []));
  assert.deepEqual(kinds, []);
  // the battery box and the power pack never overheat anything
  assert.deepEqual(run(createPower(robotOf(['power-pack'], ['servo-disk'], [[1, 2]])), 2000, [2]), []);
});

test('in physics: weak power slows a servo but never cuts its force (D-104) – a máttlaus Kraftservó holds its arm and claw out as firmly as a fitted one', async () => {
  /** The arm held out at place 1 (on the way down) for 2 s with the power model on: how far the load pulls it below that, and the servo's state. */
  async function holdOut(data) {
    const w = await createWorld();
    w.addFloor(400, 400);
    const built = buildRobot(data, () => {}), bot = addRobot(w, built, { pos: [0, 0.05, 0] });
    const limbs = createLimbs(bot, built, STEP), power = createPower(built.robot), [shoulder] = limbs.joints.arm;
    bot.power(power.gains);
    let state = '';
    for (let i = 0; i < 2 / STEP; i++) {
      limbs.reach('arm', 1, shoulder.key);
      if (power.step(bot.work)) bot.power(power.gains);
      if (bot.work(shoulder.n)) state = power.users.find(u => u.n === shoulder.n).state;
      w.step();
    }
    const out = { behind: limbs.behind(shoulder.key), state };
    w.dispose();
    return out;
  }
  const [weak, fitted] = [await holdOut(swapPart(starterRobot(), 4, 'servo-strong').robot), await holdOut(fitGift(starterRobot(), 'servo-strong', { brings: 'power-pack' }).robot)];
  console.log(`  held out: on the battery box (${weak.state}) ${weak.behind.toFixed(4)} rad below, on its pack (${fitted.state}) ${fitted.behind.toFixed(4)}`);
  assert.deepEqual([weak.state, fitted.state], ['weak', 'ok']);
  assert.ok(Math.abs(weak.behind - fitted.behind) < 0.005, 'the same hold: weak power is slower, not floppier');
});

test('two sources: a part on both asks each for half and takes the stronger strength; a second battery ends the sag', () => {
  const one = createPower(robotOf(['power-aa'], ['chassis-car3', 'chassis-car3', 'chassis-car3'], [[1, 2], [1, 3], [1, 4]]));
  run(one, 60, [2, 3, 4]);
  assert.ok(Math.abs(one.gains.get(2) - (5 / 6) ** POWER.sag) < 1e-9, '2 + 2 + 2 = 6 on one box: sag');
  const two = createPower(robotOf(['power-aa', 'power-aa'], ['chassis-car3', 'chassis-car3', 'chassis-car3'], [[1, 3], [2, 4], [2, 5]]));
  run(two, 60, [3, 4, 5]);
  assert.deepEqual([...two.gains.values()], [1, 1, 1], 'the second and third on their own box: no sag');
  assert.deepEqual(two.sources.map(s => s.load), [2, 4]);
  const shared = createPower(robotOf(['power-aa', 'power-pack'], ['servo-strong'], [[1, 3], [2, 3]]));
  run(shared, 10, [3]);
  assert.deepEqual(shared.sources.map(s => s.load), [1, 1]);
  assert.equal(shared.gains.get(3), 1, 'the pack\'s ⚡⚡ counts');
  shared.plug([{ from: 1, to: 3 }]);
  run(shared, 1, [3]);
  assert.equal(shared.gains.get(3), 0.5, 'the pack unplugged: only the box\'s ⚡');
  // two battery boxes on one car, one of them empty: the full one carries it at full speed, the empty one rests and fills
  const spare = createPower(robotOf(['power-aa', 'power-aa'], ['chassis-car3'], [[1, 3], [2, 3]])), [empty, full] = spare.sources;
  empty.left = 1;
  assert.deepEqual(run(spare, 1, [3]), ['empty 1']);
  run(spare, 60, [3]);
  assert.deepEqual(spare.sources.map(s => s.load), [0, 2]);
  assert.equal(spare.gains.get(3), 1, 'no crawl while a fresh battery is wired too');
  assert.ok(empty.left > 0 && full.left === full.full - 2 * 61 + 1, 'the empty one fills, the full one pays');
});

test('wires: a part works only while a plugged-in wire from a source reaches it', () => {
  const robot = starterRobot(), power = createPower(robot);
  assert.deepEqual([...power.gains], [[1, 1], [4, 1], [6, 1]]);
  power.plug(robot.wires.filter(w => w.to !== 1));
  run(power, 1);
  assert.deepEqual([...power.gains], [[1, 0], [4, 1], [6, 1]], 'the wheels\' wire pulled out');
  assert.equal(power.users[0].state, 'off');
  power.plug([{ from: 2, to: 1 }, { from: 3, to: 5 }, { from: 3, to: 99 }, null]);
  run(power, 1);
  assert.deepEqual([...power.gains.values()], [0, 0, 0], 'the brain gives no power, an arm takes none, odd wires are ignored');
  power.plug(robot.wires);
  run(power, 1);
  assert.deepEqual([...power.gains.values()], [1, 1, 1]);
});

test('the solar cell never runs down in the light, runs down in the shade and wakes in the light; the car3 crawls on it', () => {
  const power = createPower(robotOf(['power-solar'], ['servo-disk', 'chassis-car3'], [[1, 2], [1, 3]])), s = power.sources[0];
  assert.deepEqual(run(power, 20000, [2]), [], 'a servo in the light: for ever');
  assert.equal(s.left, s.full);
  power.step(n => (n === 3 ? 1 : 0));
  assert.ok(Math.abs(power.gains.get(3) - (1.5 / 2) ** POWER.sag) < 1e-9, 'the car asks for 2 of its 1.5: a slow crawl');
  assert.deepEqual(run(power, 20000, [3]), [], '…that never trips the fuse or runs down');
  // in the shade it lives on what it has stored – almost nothing, like a real solar cell: 0.005 Orka = 18 bolt-steps
  const shade = [];
  for (let i = 0; i < 19; i++) { power.step(n => (n === 2 ? 1 : 0), 0); shade.push(...power.events.map(e => e.kind)); }
  assert.deepEqual(shade, ['empty']);
  for (let i = 0; i < 600; i++) { power.step(() => 0, 0); assert.equal(power.events.length, 0, 'no light, no filling'); }
  assert.ok(run(power, 200, []).includes('awake 1'), 'back in the light it wakes');
});

test('Hannes’s sag whys are true: no part asks more than a battery gives, so a battery sags only with several parts on it; a solar cell sags with the car base alone', () => {
  const all = PARTS.all(), batteries = all.filter(d => d.power === 'source' && !d.light);
  const most = Math.max(...all.map(d => d.draw));
  for (const b of batteries) assert.ok(most <= b.capacity, `${b.id} gives ${b.capacity} at once; the hungriest part asks ${most}`);
  const power = createPower(robotOf(['power-solar'], ['chassis-car3'], [[1, 2]]));
  power.step(() => 1);
  assert.equal(power.users[0].state, 'sag', 'one car base on a solar cell sags: the cell is too weak, not too many drinking');
});

test('a robot needs a battery when a part uses power and it has no power source at all (a car base with only a brain)', () => {
  const car = ROBOTS.bare('chassis-car3');
  assert.equal(needsBattery(car), true, 'a car base and a brain: the car’s motor has nothing to draw from');
  assert.equal(needsBattery(addPart(car, { part: 'power-aa', on: [1, 'back'] }).robot), false, 'with a battery box on');
  assert.equal(needsBattery(ROBOTS.bare()), false, 'a plate and a brain use no power');
  assert.equal(needsBattery(newRobot('chassis-car3', { id: 'r', name: 'r' })), false, 'a new robot from the garage comes with its battery');
  assert.equal(needsBattery(starterRobot()), false);
});

test('the burst block gives a great deal at once for a moment, then fills up again in seconds', () => {
  const power = createPower(robotOf(['power-burst'], ['flipper', 'chassis-car4', 'flipper', 'flipper'], [[1, 2], [1, 3], [1, 4], [1, 5]]));
  const all = [2, 3, 4, 5], lasts = PARTS.get('power-burst').energy * POWER.orka / 9;    // 2 + 3 + 2 + 2 = 9 bolts: 8 steps
  assert.deepEqual(run(power, lasts - 1, all), [], 'nine bolts at once: no sag, no fuse');
  assert.ok(run(power, 2, all).includes('empty 1'));
  const filling = run(power, 3 * 60, []);
  assert.deepEqual(filling.filter(k => k.endsWith(' 1')), ['awake 1'], 'fresh again within a second');
  assert.ok(power.sources[0].full - power.sources[0].left < 1e-9, 'and full in three');
});

test('the same steps give the same result, and a step makes nothing new when nothing happens', () => {
  /** Play a fixed script and return everything the model holds. */
  const play = () => {
    const power = createPower(robotOf(['power-aa', 'power-lightning'], ['chassis-car4', 'flipper', 'flipper', 'servo-disk'], [[1, 3], [1, 4], [1, 5], [2, 6]]));
    const log = [];
    for (let i = 0; i < 3000; i++) {
      power.step(n => ((i >> n) & 1 ? 1 : (i % 7) / 7));
      log.push(...power.events.map(e => `${i} ${e.kind} ${e.n}`));
    }
    return JSON.stringify([log, power.sources.map(s => [s.left, s.rest, s.tired]), [...power.gains]]);
  };
  assert.equal(play(), play());
  const power = createPower(starterRobot()), events = power.events, gains = power.gains;
  run(power, 10, [1]);
  assert.ok(power.events === events && power.gains === gains, 'the same lists every step');
});

/**
 * A robot in physics with its power model, driven the way the hall does it (src/scenes/testdrive.js). Returns { bot,
 * power, limbs, boosters, boost(held), kinds (every power event so far), drive(seconds, forward, each) → how far it went (units), upright() }.
 */
async function rig(data) {
  const w = await createWorld();
  w.addFloor(800, 800);
  const built = buildRobot(data, () => assert.fail('nothing reported'));
  const bot = addRobot(w, built, { pos: [0, 0.05, 0] });
  const limbs = createLimbs(bot, built, STEP), boosters = createBoosters(bot, built, STEP), power = createPower(built.robot), kinds = [];
  let boost = false;                                     // the boost button
  bot.power(power.gains);
  /** One step: the order (if any), the power, the physics. */
  function tick(forward, each) {
    bot.drive(forward, 0);
    each?.();
    boosters.step(boost);
    if (power.step(bot.work)) bot.power(power.gains);
    kinds.push(...power.events.map(e => e.kind));
    w.step();
    bot.remember();
  }
  for (let i = 0; i < 30; i++) tick(0);
  return {
    w, bot, built, power, limbs, boosters, kinds,
    /** Hold the boost button (or let it go). */
    boost(held) { boost = held; },
    /** Drive for `seconds` (forward −1 to 1), calling each() before every step; returns how far the robot went. */
    drive(seconds, forward, each) {
      const from = { ...bot.main.translation() };
      for (let i = 0; i < seconds / STEP; i++) tick(forward, each);
      const to = bot.main.translation();
      assert.ok(!bot.isWild(), 'nothing goes wild');
      return Math.hypot(to.x - from.x, to.z - from.z);
    },
    /** How upright it stands (1 = upright). */
    upright() { const r = bot.main.rotation(); return 1 - 2 * (r.x * r.x + r.z * r.z); },
  };
}

test('in physics: the starter on full speed nonstop drives about 4 minutes on its battery box, then crawls; 3 s of standing still bring it back (D-076)', async () => {
  const r = await rig(starterRobot()), s = r.power.sources[0];
  const speed = () => Math.hypot(r.bot.main.linvel().x, r.bot.main.linvel().z);
  let seconds = 0;
  for (let way = 1; !r.kinds.includes('empty') && seconds < 600; way = -way, seconds += 10) r.drive(10, way);   // back and forth
  assert.ok(r.kinds.includes('empty'));
  // when: the battery box's energy over the car's 2 bolts (it ran empty in the last 10 s stretch)
  const lasts = AA.energy * POWER.orka / 2 / 60;
  assert.ok(seconds >= lasts && seconds - 10 < lasts, `empty after ${lasts} s of driving (in the stretch up to ${seconds} s)`);
  const other = await rig(starterRobot());
  other.drive(1, 1);
  const fresh = other.drive(1, 1);                         // a fresh one's speed (units in a second)
  r.drive(2, 1);                                           // still holding the button: it crawls on
  const tired = r.drive(1, 1);
  console.log(`  full speed ${fresh.toFixed(1)} units/s for ${lasts / 60} minutes, then a crawl at ${tired.toFixed(1)} units/s (${(tired / fresh * 100).toFixed(0)} %)`);
  assert.ok(tired > 0.15 * fresh && tired < 0.35 * fresh, 'tired: it crawls at about a quarter of its speed – it never just stops');
  assert.ok(s.tired && r.kinds.filter(k => k === 'empty').length === 1, 'and stays tired while he drives on');
  r.drive(2.9, 0);
  assert.ok(s.tired, 'standing still a little under 3 s: not yet');
  r.drive(0.2, 0);
  assert.ok(!s.tired && r.kinds.includes('awake'), 'about 3 s: fresh again');
  r.drive(1, 1);
  const again = r.drive(1, 1);
  assert.ok(again > 0.9 * fresh, `and off at full speed (${again.toFixed(1)} units/s)`);
});

test('in physics: too many motors on one battery box drive visibly slower; a power pack or a second battery fixes it (lesson 65)', async () => {
  const went = {};
  for (const [name, make] of Object.entries({ box: POWER_BUILDS.hungryCar, pack: POWER_BUILDS.packCar, two: POWER_BUILDS.twoBoxCar })) {
    const r = await rig(make());
    r.drive(1, 1);                                         // up to speed first
    went[name] = r.drive(3, 1);
    assert.deepEqual(r.kinds, [], `${name}: no fuse, nothing empty`);
    assert.equal(r.power.users.some(u => u.state === 'sag'), name === 'box', `${name}: sag`);
  }
  console.log(`  3 s at top speed: one battery box ${went.box.toFixed(1)} units, a power pack ${went.pack.toFixed(1)}, two boxes ${went.two.toFixed(1)}`);
  assert.ok(went.box < 0.75 * went.pack && went.box < 0.75 * went.two, 'on one box it is clearly slower');
  assert.ok(went.box > 0.3 * went.pack, 'but it still drives');
});

test('in physics: the lightning pack on the starter\'s wheels is turbo, then runs hot, cools a moment, and it drives again (lesson 64)', async () => {
  const box = await rig(starterRobot()), bolt = await rig(POWER_BUILDS.lightningCar());
  const plain = box.drive(1.4, 1), turbo = bolt.drive(1.4, 1);
  assert.deepEqual(bolt.kinds, [], 'not yet');
  assert.ok(turbo > plain * 1.08, `turbo: ${turbo.toFixed(1)} against ${plain.toFixed(1)} units`);
  bolt.drive(0.2, 1);
  assert.deepEqual(bolt.kinds, ['overheat']);
  bolt.drive(1.2, 1);
  const speed = () => Math.hypot(bolt.bot.main.linvel().x, bolt.bot.main.linvel().z);
  assert.ok(speed() < 0.5, 'it stands still while the wheels cool');
  bolt.drive(2, 1);
  assert.ok(bolt.kinds.includes('cooled') && speed() > 5, 'and drives again by itself, within 2 s of running hot');
  assert.ok(bolt.upright() > 0.9 && box.upright() > 0.9);
  assert.deepEqual(box.kinds, [], 'the battery box: nothing ever happens');
});

test('in physics: a flipper flips on the battery box and on the burst block; the burst block then fills up again (lesson 46)', async () => {
  for (const [source, make] of [['power-aa', BUILDS.flipperCar], ['power-burst', POWER_BUILDS.burstFlipper]]) {
    const r = await rig(make()), plate = r.limbs.joints.arm[0];
    r.drive(0.4, 0, () => r.limbs.reach('arm', Infinity, plate.key));
    const out = Math.abs(r.bot.angle(plate.key));
    assert.ok(out > 1.3, `${source}: the flipper is out (${out.toFixed(2)} rad)`);
    if (source === 'power-burst') {
      // a flip takes a good part of what the block holds: flipping on and on empties it within seconds (then the
      // flipper only crawls); a moment of rest makes it fresh again, and after three seconds it is full
      const s = r.power.sources[0];
      let i = 0;
      r.drive(3, 0, () => r.limbs.reach('arm', Math.floor(i++ / 12) % 2 ? Infinity : 0, plate.key));
      assert.ok(r.kinds.includes('empty') && s.tired, 'it runs out');
      r.drive(3.2, 0);
      assert.ok(r.kinds.includes('awake') && s.left === s.full, 'resting, it is fresh again and fills up');
    } else assert.deepEqual(r.kinds, []);
  }
});

test('the solar car crawls for ever in the light: slowly, never stopping (lesson 66, without the shade)', async () => {
  const solar = await rig(POWER_BUILDS.solarCar()), box = await rig(starterRobot());
  solar.drive(1, 1); box.drive(1, 1);
  const crawl = solar.drive(20, 1), full = box.drive(3, 1) * 20 / 3;
  console.log(`  20 s at top speed: the solar car ${crawl.toFixed(0)} units (the battery box would go ${full.toFixed(0)})`);
  assert.deepEqual(solar.kinds, [], 'no fuse, never empty');
  assert.ok(crawl > 0.3 * full && crawl < 0.75 * full, 'a slow, steady crawl');
});

test('the starter robot and every example robot work on their own source: no sag, no fuse, no weak part but a flipper – also with everything held at once', async () => {
  for (const [name, make] of Object.entries({ starter: starterRobot, ...BUILDS })) {
    const r = await rig(make()), states = new Set(), weak = new Set();
    const ids = new Map(r.built.parts.map(p => [p.n, p.def.id]));
    /** Hold the arm and claw buttons (down and open, then up and closed) while it drives, and note every part's state. */
    const hold = place => () => {
      for (const j of r.limbs.joints.arm.slice(0, 1)) r.limbs.reach('arm', place, j.key);
      r.limbs.reach('claw', place);
      for (const u of r.power.users) {
        if (u.state === 'weak') weak.add(ids.get(u.n)); else states.add(u.state);
      }
    };
    r.boost(true);                                         // (the boost button too, for the robots with a booster)
    r.drive(2, 1, hold(Infinity));
    r.boost(false);
    r.drive(2, -1, hold(0));
    assert.deepEqual(r.kinds, [], name);
    const { users } = r.power;                             // (the free-wheel cart has none: it uses no power at all)
    assert.deepEqual([...states].sort(), !users.length ? [] : users.some(u => u.state === 'off') ? ['off', 'ok'] : ['ok'], name);
    // (the flipper wants ⚡2, D-115: on a battery box it snaps at half speed – on purpose, its upgrade is a Hleðslupakki)
    assert.ok([...weak].every(id => id === 'flipper'), `${name}: only a flipper is weak (${[...weak]})`);
    assert.ok(r.power.sources.every(s => s.left > 0.9 * s.full), `${name}: four seconds of play use little energy`);
  }
});

test('the gift parts on the model: the booster asks for power only while it blows, without a wire it does not push, the bubble blower and the light bar ask all the time', async () => {
  const jet = await rig(BUILDS.boosterCar()), load = () => jet.power.sources[0].load;
  jet.drive(0.5, 0);
  assert.equal(load(), 0, 'at rest nothing is asked');
  jet.boost(true);
  jet.drive(0.2, 0);
  assert.equal(load(), PARTS.get('booster').draw, 'blowing, the booster asks for its draw');
  jet.drive(2, 0);
  assert.equal(load(), 0, 'the tank is empty: it asks for nothing more');
  jet.boost(false);
  // the booster's wire pulled out: no push, nothing asked
  jet.drive(3, 0);
  jet.power.plug(jet.built.robot.wires.filter(w => w.to !== 5));
  jet.drive(0.1, 0);
  jet.boost(true);
  assert.ok(jet.drive(0.5, 0) < 0.05 && load() === 0, 'without power it does not push');
  const party = await rig(BUILDS.partyCar());
  party.drive(0.5, 0);
  assert.equal(party.power.sources[0].load, PARTS.get('light-bar').draw + PARTS.get('bubbles').draw, 'the light bar and the bubble blower work whenever they have power');
  // the monster wheel's stronger motor (1.5 × a Hjól's push) asks for 1.5 × a Hjól's power
  const wheel = PARTS.get('mover-wheel'), monster = PARTS.get('mover-wheel-monster');
  assert.equal(monster.draw / wheel.draw, monster.links.wheel.strength / (wheel.links.wheel.strength ?? 1));
});

test('in physics: the owner\'s robot (four Hjól, servo, arm, servo, claw – 7 parts on an 8-port brain) drives on one battery box too; driving, lifting and closing all at once it sags there (the power pack runs it all: the test above)', async () => {
  const onBox = BUILDS.armBoxCar();
  onBox.parts = onBox.parts.map(p => (p.part === 'power-pack' ? { ...p, part: 'power-aa' } : p));
  const bot = await rig(onBox);
  const { wheel, arm, claw } = bot.limbs.joints;
  assert.deepEqual([wheel.length, arm.length, new Set(claw.map(j => j.n)).size], [4, 2, 1], 'four wheels, two arm joints, a claw');
  bot.drive(1, 1);
  const went = bot.drive(2, 1);
  assert.deepEqual(bot.kinds, [], 'no fuse, nothing empty');
  assert.ok(bot.power.users.every(u => u.state === 'ok'), `driving alone, every part has power (${bot.power.users.map(u => u.state)})`);
  assert.ok(bot.upright() > 0.9, 'it stays on its wheels');
  assert.ok(went > 3, `and it gets somewhere (${went.toFixed(1)} units in 2 s)`);
  let sagged = false;
  bot.drive(2, -1, () => {
    for (const j of arm) bot.limbs.reach('arm', Infinity, j.key);
    bot.limbs.reach('claw', 0);
    sagged ||= bot.power.users.some(u => u.state === 'sag');
  });
  assert.ok(sagged && !bot.kinds.includes('fuse'), 'everything at once on one battery box: it sags (slower), no fuse');
});
