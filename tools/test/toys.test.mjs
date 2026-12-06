/* Unit tests for the test hall's physics toys (src/sim/toys.js, placed by LAYOUT in src/scenes/hall.js) and the
   gravity switch (PLANETS and setGravity in src/sim/world.js), with real physics in Node: the toys stand still until
   hit, pins fall, the ball scores, dominoes topple in order, the Geysir throws the robot up and it lands on its
   wheels on every world, gravity changes how fast things fall – and the same drive gives exactly the same result. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LAYOUT } from '../../src/scenes/hall.js';
import { createWorld, PLANETS, STEP } from '../../src/sim/world.js';
import { addToys, createGeysir } from '../../src/sim/toys.js';
import { starterRig } from './rig.mjs';
import { createAir } from '../../src/sim/bigair.js';

const SECOND = Math.round(1 / STEP);

/** How much a body's top points up (1 = upright, 0 = on its side). */
const upness = body => { const r = body.rotation(); return 1 - 2 * (r.x * r.x + r.z * r.z); };

/** The hall with its toys (and the starter robot at pos, turned by yaw, if a robot is wanted). Returns { w, toys, rig?, reports, run(seconds, each?) }. */
async function hall({ robot = null } = {}) {
  const rig = robot && await starterRig({ statics: LAYOUT.statics, ...robot });
  const w = rig?.w ?? await createWorld();
  if (!rig) w.addStatics(LAYOUT.statics);
  const reports = [];
  const toys = addToys(w, LAYOUT.toys, LAYOUT.goal, (code, detail) => reports.push(`${code} ${detail}`));
  let tick = 0, goals = 0;
  /** Run `seconds` of physics (toys checked every step); each(tick) is called after every step. */
  function run(seconds, each) {
    for (let i = 0; i < seconds * SECOND; i++) {
      w.step();
      if (toys.step(tick)) goals++;
      each?.(tick);
      tick++;
    }
  }
  return { w, toys, rig, reports, run, get goals() { return goals; } };
}

/** Every toy's pose, as plain numbers (to compare two runs). */
const poses = toys => toys.list.map(({ body }) => [body.translation(), body.rotation()].flatMap(v => Object.values(v)));

/** The toys of one kind, in order. */
const kind = (toys, name) => toys.list.filter(e => e.toy.kind === name);

/** The robot drives straight down the bowling lane into the pins (as holding the up button does). */
async function bowl() {
  const h = await hall({ robot: { pos: [LAYOUT.toys[0].pos[0], 0.05, 10], yaw: Math.PI } });
  h.rig.bot.drive(1, 0);
  h.run(1.6);
  h.rig.bot.drive(0, 0);
  h.run(3);
  return h;
}

test('every toy stands still where the layout puts it, and falls asleep (a still hall costs nothing)', async () => {
  const { toys, run, reports } = await hall();
  run(2);
  for (const { toy, body } of toys.list) {
    const p = body.translation();
    assert.ok(Math.hypot(p.x - toy.pos[0], p.y - toy.pos[1], p.z - toy.pos[2]) < 0.05, `${toy.kind} at ${toy.pos} stays (now ${p.x}, ${p.y}, ${p.z})`);
  }
  assert.ok(toys.still, 'all asleep after 2 s');
  assert.deepEqual(reports, []);
});

test('driving down the lane knocks the pins over, and everything comes to rest again', async () => {
  const { toys, rig, reports, run } = await bowl();
  const down = kind(toys, 'pin').filter(e => upness(e.body) < 0.7).length;
  assert.ok(down >= 8, `${down} of 10 pins down`);
  run(4);
  assert.ok(toys.still, 'the pins stop rolling and sleep');
  assert.ok(!rig.bot.isWild() && toys.list.every(e => !rig.w.isWild(e.body)) && reports.length === 0, 'nothing went wild');
});

test('the ball pushed into the goal counts once, then comes back to its spot', async () => {
  const h = await hall();
  const ball = kind(h.toys, 'ball')[0];
  ball.body.setLinvel({ x: 0, y: 0, z: -10 }, true);
  h.run(1.5);
  assert.equal(h.goals, 1, 'one goal');
  h.run(4);
  const p = ball.body.translation(), [x, y, z] = ball.toy.pos;
  assert.equal(h.goals, 1, 'still one goal: it counts once');
  assert.ok(Math.hypot(p.x - x, p.z - z) < 0.3 && Math.abs(p.y - y) < 0.05, `back on its spot (${p.x}, ${p.y}, ${p.z})`);
});

test('a ball rolled past the goal does not count', async () => {
  const h = await hall();
  kind(h.toys, 'ball')[0].body.setLinvel({ x: 12, y: 0, z: -6 }, true);
  h.run(3);
  assert.equal(h.goals, 0);
});

test('a push on the first domino topples the whole row, one after the other', async () => {
  const h = await hall();
  const row = kind(h.toys, 'domino'), first = row[0].body, a = row[0].toy.yaw;
  const fell = row.map(() => null);
  first.applyImpulseAtPoint({ x: Math.sin(a) * 1.2, y: 0, z: Math.cos(a) * 1.2 }, { ...first.translation(), y: 2.5 }, true);
  h.run(4, tick => row.forEach((e, i) => { if (fell[i] === null && upness(e.body) < 0.7) fell[i] = tick; }));
  assert.ok(fell.every(t => t !== null), `every domino fell (${fell})`);
  assert.ok(fell.every((t, i) => i === 0 || t > fell[i - 1]), `in order (${fell})`);
});

test('the crate tower stands until hit, then is knocked away; "tidy" builds it again', async () => {
  const h = await hall({ robot: { pos: [0, 0.05, 12], yaw: -Math.PI / 2 } });      // by the pad, facing the tower (−X)
  const tower = kind(h.toys, 'crate').slice(0, 4);
  h.run(1);
  /** How far the crate of the tower that moved least is from its place. */
  const least = () => Math.min(...tower.map(({ toy, body }) => { const p = body.translation(); return Math.hypot(p.x - toy.pos[0], p.y - toy.pos[1], p.z - toy.pos[2]); }));
  assert.ok(least() < 1e-3 || tower.every(({ body }) => body.isSleeping()), 'it stands still until hit');
  h.rig.bot.drive(1, 0);                                                        // into the tower (it slides or tumbles)
  h.run(2);
  h.rig.bot.drive(0, 0);
  h.run(2);
  assert.ok(least() > 1, `every crate of the tower was knocked off its place (the least moved ${least().toFixed(2)})`);
  h.toys.tidy();
  h.rig.bot.reset([0, 0.05, 10], Math.PI);
  h.run(2);
  for (const { toy, body } of h.toys.list) {
    const p = body.translation();
    assert.ok(Math.hypot(p.x - toy.pos[0], p.y - toy.pos[1], p.z - toy.pos[2]) < 0.05, `${toy.kind} back at ${toy.pos}`);
  }
  assert.ok(h.toys.still, 'and asleep again');
});

test('the Geysir throws the robot up and it lands on its wheels, on Earth, the Moon and Mars', async () => {
  const peaks = {};
  for (const planet of Object.keys(PLANETS)) {
    const [x, z] = LAYOUT.geysir.centre;
    const rig = await starterRig({ statics: LAYOUT.statics, pos: [x, 0.05, z], yaw: Math.PI });
    rig.w.setGravity(PLANETS[planet]);
    const geysir = createGeysir(LAYOUT.geysir);
    let launches = 0, peak = 0;
    for (let i = 0; i < 8 * SECOND; i++) {
      rig.w.step();
      if (geysir.step(rig.bot, rig.w.gravity)) launches++;
      peak = Math.max(peak, rig.bot.main.translation().y);
    }
    const p = rig.pose();
    peaks[planet] = peak;
    assert.equal(launches, 1, `${planet}: one eruption while it stands on the pad`);
    assert.ok(p.up > 0.9 && !p.wild && p.y < 0.2, `${planet}: back on the floor, upright (up ${p.up}, y ${p.y})`);
  }
  assert.ok(peaks.earth > 10 && peaks.earth < 14, `Earth: about 12 units up (${peaks.earth})`);
  assert.ok(peaks.moon > 20 && peaks.moon < 23 && peaks.mars > 20 && peaks.mars < 23, `Moon and Mars: higher, under the ceiling (${peaks.moon}, ${peaks.mars})`);
});

test('the Geysir waits until the robot has driven off before it erupts again', async () => {
  const [x, z] = LAYOUT.geysir.centre;
  const rig = await starterRig({ statics: LAYOUT.statics, pos: [x, 0.05, z], yaw: Math.PI });
  const geysir = createGeysir(LAYOUT.geysir);
  let launches = 0;
  /** Run some seconds, counting eruptions. */
  const run = seconds => { for (let i = 0; i < seconds * SECOND; i++) { rig.w.step(); if (geysir.step(rig.bot, rig.w.gravity)) launches++; } };
  run(4);
  assert.equal(launches, 1, 'once, then it stays quiet under the robot');
  rig.bot.reset([x, 0.05, z - 6], Math.PI); run(1);                       // off the pad…
  rig.bot.reset([x, 0.05, z], Math.PI); run(2);                           // …and back on
  assert.equal(launches, 2, 'erupts again once it came back');
});

test('the jump ramp throws the robot over its lip, longer on Mars and the Moon, and on Earth it often lands on its wheels', async () => {
  // where a jump ends is chaotic (a hair to the side and it noses over at the bottom), so it jumps from 14 spots of
  // the run-up. Each time it drives at the ramp, climbs it and flies off its lip; once it is past the ramp's back foot
  // (z −4) and down on the floor, he lets go. Counted: the steps it flies over the ramp (every piece 0.1 off what is under
  // it: on Earth a hop of a few steps, the Moon throws it far)
  const spots = [20, 22].flatMap(z => [19.5, 20, 20.5, 21, 21.5, 22, 22.5].map(x => [x, 0.05, z]));
  const fly = {}, upright = {};
  for (const planet of Object.keys(PLANETS)) {
    fly[planet] = 0; upright[planet] = 0;
    for (const pos of spots) {
      const rig = await starterRig({ statics: LAYOUT.statics, pos, yaw: Math.PI });                 // facing the ramp
      rig.w.setGravity(PLANETS[planet]);
      rig.bot.drive(1, 0);
      for (let i = 0; i < 6 * SECOND; i++) {
        rig.w.step();
        const lifted = rig.bot.clearance();
        if (rig.pose().z > -4) fly[planet] += lifted > 0.1 ? 1 : 0;
        else if (lifted < 0.05) break;
      }
      rig.bot.drive(0, 0);
      rig.still(3);
      const end = rig.pose();
      assert.ok(!end.wild, `${planet} from ${pos}: nothing goes wild`);
      upright[planet] += end.up > 0.9 ? 1 : 0;
      rig.w.dispose();
    }
  }
  console.log(`  steps flying over the ramp: ${JSON.stringify(fly)}; jumps that end on the wheels: ${JSON.stringify(upright)} of ${spots.length}`);
  assert.ok(fly.earth > 0 && fly.mars > fly.earth && fly.moon > 1.5 * fly.earth, `it flies, longer where gravity is weaker: ${JSON.stringify(fly)}`);
  // (about 6 in 10 end on the wheels, measured over 45 spots – before and after the wheel gearboxes)
  assert.ok(upright.earth >= spots.length / 2, `on Earth at least half the jumps end on the wheels (${upright.earth} of ${spots.length})`);
});

test('at full speed off the jump ramp the starter lands on its wheels on Earth, and on the Moon it flies: the big-air moment ("Vá!", B-081)', async () => {
  // his case: from anywhere on the run-up, full speed ahead at the ramp (the drive button, held); the hall's own rule for
  // the slow motion (src/sim/bigair.js): real air under every piece AND carried a good way across. (On Earth the
  // starter's motors only drop it a little past the lip – no cheer for that.)
  const spots = [20, 22].flatMap(z => [19.5, 20, 20.5, 21, 21.5, 22, 22.5].map(x => [x, 0.05, z]));
  const wows = { earth: 0, moon: 0 }, upright = { earth: 0, moon: 0 };
  for (const planet of Object.keys(wows)) {
    for (const pos of spots) {
      const rig = await starterRig({ statics: LAYOUT.statics, pos, yaw: Math.PI });
      rig.w.setGravity(PLANETS[planet]);
      rig.bot.drive(1, 0);
      const air = createAir();
      let wow = false;
      for (let i = 0; i < 6 * SECOND && !(rig.pose().z < -6 && rig.bot.clearance() < 0.05); i++) {
        rig.w.step();
        const at = rig.bot.main.translation();
        wow ||= air.see(rig.bot.clearance(), at.x, at.z);
      }
      rig.bot.drive(0, 0);
      rig.still(3);
      wows[planet] += wow ? 1 : 0;
      upright[planet] += rig.pose().up > 0.9 ? 1 : 0;
      rig.w.dispose();
    }
  }
  console.log(`  big air from ${spots.length} spots: ${JSON.stringify(wows)}; on its wheels after: ${JSON.stringify(upright)}`);
  assert.ok(wows.moon >= spots.length / 2, 'on the Moon from most of the run-up it really flies');
  assert.ok(upright.earth >= spots.length - 1, 'and on Earth it comes down on its wheels');
});

test('gravity sets how fast things fall: Earth, Mars and the Moon (½ g t²)', async () => {
  for (const [planet, g] of Object.entries(PLANETS)) {
    const w = await createWorld();
    w.setGravity(g);
    assert.equal(w.gravity, g);
    const ball = w.addLoose({ shape: { type: 'ball', r: 0.5 }, pos: [0, 50, 0], mass: 1 });
    for (let i = 0; i < SECOND; i++) w.step();
    const fallen = 50 - ball.translation().y;
    assert.ok(Math.abs(fallen - g / 2) < g * 0.02, `${planet}: fell ${fallen} units in 1 s (½ g = ${g / 2})`);
    w.dispose();
  }
  assert.ok(Math.abs(PLANETS.earth / PLANETS.moon - 6.06) < 0.05 && Math.abs(PLANETS.mars - 37.1) < 1e-9, 'real values × 10');
});

test('the same drive gives exactly the same toys (deterministic)', async () => {
  const a = await bowl(), b = await bowl();
  assert.deepEqual(poses(a.toys), poses(b.toys));
  assert.ok(poses(a.toys).flat().every(Number.isFinite), 'no broken numbers');
});

test('a toy whose physics breaks goes back to its place (RA-F02)', async () => {
  const h = await hall();
  const pin = kind(h.toys, 'pin')[0];
  pin.body.setTranslation({ x: 0, y: 1e4, z: 0 }, true);                  // flown off
  h.run(0.1);
  const p = pin.body.translation();
  assert.ok(Number.isFinite(p.x) && Math.hypot(p.x - pin.toy.pos[0], p.z - pin.toy.pos[2]) < 0.05, 'back on its spot');
  assert.deepEqual(h.reports, ['RA-F02 pin']);
});
