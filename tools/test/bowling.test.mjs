/* Bowling in the test hall, with real physics in Node (the pins, the beach ball and the heavy bowling ball: LAYOUT in
   src/scenes/hall.js, src/sim/toys.js; the speed switch: paceOf in src/ui/drive.js):
   - the pin table: the starter robot at the head of the lane pushes a ball and stops before the pins, the way a child
     does it – aimed a little differently each time (turned a moment first, or not), held a little longer or shorter,
     on the snail (Hægt) and on the hare (Hratt). A faster push knocks more pins, the heavy ball knocks clearly more than
     the beach ball, a strike stays possible but rare; tries where the robot came near the pins itself don't count (the
     lessons say "too far");
   - every try ends with the pins lying still (the hall may draw calmly again) and none left the hall;
   - driven straight through, the robot still knocks most of the pins (the first crash);
   - the speed switch halves the squares driven in a second;
   - the heavy ball is a prize: away (no physics, not drawn, never grabbed) until he has won it, then at the head of the
     lane (the day he wins it, it drops in onto its spot), where the robot can push it into the pins;
   - a pin that leans on another or lies on its belly comes to rest (it doesn't rock on).
   The table is printed (node --test shows it) so the numbers can be read. Run: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { buildRobot } from '../../src/parts/build.js';
import { starterRobot } from '../../src/parts/starter.js';
import { createWorld, STEP } from '../../src/sim/world.js';
import { addRobot, clearSpot } from '../../src/sim/robot.js';
import { addToys } from '../../src/sim/toys.js';
import { createPower } from '../../src/sim/power.js';
import { createLimbs } from '../../src/sim/limbs.js';
import { createGrab } from '../../src/sim/grab.js';
import { createFeats } from '../../src/sim/feats.js';
import { stageToys } from '../../src/learn/stage.js';
import { standingHeight } from '../../src/learn/look.js';
import { frontOf } from '../../src/sim/measure.js';
import { LAYOUT } from '../../src/scenes/hall.js';
import { paceOf, SLOW } from '../../src/ui/drive.js';

const SECOND = Math.round(1 / STEP);
const HAND_SPIN = 0.5;                                    // the turn buttons' speed (src/scenes/testdrive.js)
const NEAR = 1.5;                                         // the lessons' "too far": the robot's front this near where a pin stood (src/learn/checks.js)
const HALF = 25;                                          // the low walls (src/scenes/hall.js): every pin stays inside
const KNOCKED = 0.82;                                     // a pin leaning more than this (its up) is knocked, as the lessons count
const PINS = LAYOUT.toys.filter(t => t.kind === 'pin');

/** How much a body's top points up (1 = upright, 0 = on its side). */
const upness = body => { const r = body.rotation(); return 1 - 2 * (r.x * r.x + r.z * r.z); };

/**
 * The hall with the starter robot at the head of the lane (where the bowling lessons start it) and every toy in its
 * place; `ball` = the kind of ball set out just in front of its nose (as the lessons do), or none. Returns { w, bot,
 * toys, reports, step(forward, turn, slow) }.
 */
async function lane(ball = null) {
  const w = await createWorld();
  w.addStatics(LAYOUT.statics);
  const built = buildRobot(starterRobot(), () => {});
  const start = LAYOUT.lane.start;
  const spawn = { pos: clearSpot(built, { ...start, pos: [start.pos[0], 0.05, start.pos[2]], area: LAYOUT.spawn.area }, LAYOUT.statics), yaw: start.yaw };
  const bot = addRobot(w, built, spawn), reports = [];
  const toys = addToys(w, LAYOUT.toys, LAYOUT.goal, (code, detail) => reports.push(`${code} ${detail}`));
  toys.tidy(ball ? stageToys([{ kind: ball, at: 'front', ahead: 1.5 }], built, spawn, LAYOUT.toys, standingHeight) : []);
  const power = createPower(built.robot);
  bot.power(power.gains);
  let tick = 0;
  /** One physics step with the arrows held (forward, turn: −1 … 1) at the speed switch's pace (slow: the snail). */
  function step(forward, turn, slow) {
    const pace = paceOf(slow, 1);
    bot.drive(forward * pace, turn * HAND_SPIN * pace, false);
    if (power.step(bot.work)) bot.power(power.gains);
    w.step();
    bot.remember();
    toys.step(tick++);
  }
  return { w, bot, built, toys, reports, step };
}

/**
 * A child's push: turn `turn` seconds (− right) to aim, hold forward `hold` seconds, let go and watch until everything
 * lies still (at most 12 s). Returns { down: pins knocked, near: the robot's front came within NEAR of where a pin
 * stood, settled: seconds after letting go until every pin lay still, out: a pin left the hall, reports }.
 */
async function push(ball, slow, turn, hold) {
  const h = await lane(ball), { ahead } = frontOf(h.built);
  /** The middle of the robot's nose over the floor (as the lessons' look has it, src/learn/look.js). */
  const front = () => {
    const p = h.bot.main.translation(), r = h.bot.main.rotation(), ax = 2 * (r.x * r.z + r.w * r.y), az = 1 - 2 * (r.x * r.x + r.y * r.y), flat = Math.hypot(ax, az) || 1;
    return { x: p.x + ahead * ax / flat, z: p.z + ahead * az / flat };
  };
  let near = false;
  const watch = () => { const f = front(); near ||= PINS.some(p => Math.hypot(f.x - p.pos[0], f.z - p.pos[2]) < NEAR); };
  for (let i = 0; i < Math.abs(turn) * SECOND; i++) { h.step(0, Math.sign(turn), slow); watch(); }
  for (let i = 0; i < hold * SECOND; i++) { h.step(1, 0, slow); watch(); }
  const pins = h.toys.list.filter(e => e.toy.kind === 'pin');
  let settled = -1;
  for (let i = 0; i < 12 * SECOND && settled < 0; i++) {
    h.step(0, 0, slow);
    watch();
    if (i > SECOND && pins.every(e => e.body.isSleeping())) settled = i / SECOND;
  }
  const down = pins.filter(e => upness(e.body) < KNOCKED).length;
  const out = pins.some(e => { const p = e.body.translation(); return Math.abs(p.x) > HALF || Math.abs(p.z) > HALF; });
  h.w.dispose();
  return { down, near, settled, out, reports: h.reports };
}

// a child's tries: aims (seconds turned first; − right) × how long the short push is held (the lessons ask for a short
// push and a stop, the same on the snail and on the hare) – and on the snail, a child who holds on until the ball is
// nearly there (the robot goes half as fast)
const AIMS = [0, 0.05, -0.08, 0.12, -0.14];
const HOLDS = { fast: [0.6, 0.75, 0.9], slow: [0.6, 0.75, 0.9], 'slow, held on': [1.1, 1.4, 1.7] };

/** The mean of a list of numbers. @param {number[]} a */
const mean = a => a.reduce((s, n) => s + n, 0) / a.length;
/** How often a try from list a knocks more than one from list b (ties count half): 0 … 1. */
const beats = (a, b) => mean(a.flatMap(x => b.map(y => (x > y ? 1 : x === y ? 0.5 : 0))));

test('the pin table: a faster push knocks more, the heavy ball clearly more than the beach ball; the pins settle and stay in the hall', async () => {
  const table = {};
  for (const ball of ['ball', 'heavyBall']) {
    for (const speed of Object.keys(HOLDS)) {
      const row = table[`${ball} ${speed}`] = { counts: [], near: 0, settled: 0 };
      for (const turn of AIMS) {
        for (const hold of HOLDS[speed]) {
          const run = await push(ball, speed !== 'fast', turn, hold);
          assert.ok(run.settled >= 0 && run.settled < 10, `${ball} ${speed} turn ${turn} hold ${hold}: the pins lie still again (${run.settled} s)`);
          assert.ok(!run.out && run.reports.length === 0, `${ball} ${speed} turn ${turn} hold ${hold}: every pin in the hall, nothing wild (${run.reports})`);
          row.settled = Math.max(row.settled, run.settled);
          if (run.near) row.near++; else row.counts.push(run.down);
        }
      }
    }
  }
  const lines = Object.entries(table).map(([name, r]) =>
    `${name.padEnd(15)} mean ${mean(r.counts).toFixed(1)}  tries ${[...r.counts].sort((a, b) => a - b).join(' ')}  strikes ${r.counts.filter(n => n === 10).length}  too near ${r.near}  settled ≤ ${r.settled.toFixed(1)} s`);
  console.log(`pins knocked by a pushed ball (${AIMS.length} aims × 3 holds each):\n${lines.join('\n')}`);
  const c = name => table[name].counts;
  for (const name of Object.keys(table)) assert.ok(c(name).length >= 10, `${name}: most tries count (${table[name].near} too near)`);
  assert.ok(mean(c('ball fast')) >= 2.4, `the beach ball pushed fast knocks a few pins (${mean(c('ball fast')).toFixed(1)})`);
  for (const ball of ['ball', 'heavyBall']) {
    const [fast, slow] = [c(`${ball} fast`), c(`${ball} slow`)];
    console.log(`${ball}: P(hare beats snail) ${beats(fast, slow).toFixed(2)}`);
    assert.ok(mean(fast) - mean(slow) >= 1.5 && beats(fast, slow) >= 0.8, `${ball}: the same short push knocks more on the hare than on the snail`);
    assert.ok(mean(c(`${ball} slow, held on`)) <= mean(fast) + 0.5, `${ball}: held on longer on the snail, still no more than on the hare`);
  }
  assert.ok(mean(c('heavyBall fast')) >= 5 && mean(c('heavyBall fast')) - mean(c('ball fast')) >= 2, 'the heavy ball knocks clearly more than the beach ball');
  console.log(`P(heavy beats beach, on the hare) ${beats(c('heavyBall fast'), c('ball fast')).toFixed(2)}`);
  assert.ok(beats(c('heavyBall fast'), c('ball fast')) >= 0.7, 'pushed the same way, the heavy ball mostly knocks more');
  const strikes = Object.values(table).flatMap(r => r.counts).filter(n => n === 10).length;
  assert.ok(strikes <= c('heavyBall fast').length / 3, `a strike with a pushed ball is rare (${strikes})`);
});

test('driven straight through, the robot still knocks most of the pins – fast or slow – and they settle', async () => {
  const counts = [];
  for (const [slow, turn, hold] of [[false, 0, 2.5], [false, 0.06, 2], [false, -0.1, 2], [true, 0, 4], [true, 0.08, 4]]) {
    const h = await lane();
    for (let i = 0; i < Math.abs(turn) * SECOND; i++) h.step(0, Math.sign(turn), slow);
    for (let i = 0; i < hold * SECOND; i++) h.step(1, 0, slow);
    for (let i = 0; i < 8 * SECOND; i++) h.step(0, 0, slow);
    const pins = h.toys.list.filter(e => e.toy.kind === 'pin');
    counts.push(pins.filter(e => upness(e.body) < KNOCKED).length);
    assert.ok(pins.every(e => e.body.isSleeping()) && h.reports.length === 0, 'they lie still, nothing went wild');
    h.w.dispose();
  }
  console.log(`pins knocked by the robot driven through: ${counts.join(' ')}`);
  assert.ok(counts.every(n => n >= 5), `many pins every time (${counts})`);
});

test('the speed switch: the snail drives half as far in a second as the hare; creeping to a toy stays as slow as it was', async () => {
  const far = {};
  for (const slow of [false, true]) {
    const h = await lane();
    const from = { ...h.bot.main.translation() };
    for (let i = 0; i < 0.5 * SECOND; i++) h.step(1, 0, slow);        // under way
    const mid = { ...h.bot.main.translation() };
    for (let i = 0; i < SECOND; i++) h.step(1, 0, slow);
    const to = h.bot.main.translation();
    far[slow ? 'slow' : 'fast'] = Math.hypot(to.x - mid.x, to.z - mid.z);
    assert.ok(Math.hypot(mid.x - from.x, mid.z - from.z) > 0.5, 'it moved off');
    h.w.dispose();
  }
  const ratio = far.slow / far.fast;
  console.log(`one second at full speed: ${far.fast.toFixed(1)} units, on the snail: ${far.slow.toFixed(1)} (${ratio.toFixed(2)})`);
  assert.ok(Math.abs(ratio - SLOW) < 0.08, `about half (${ratio.toFixed(2)})`);
  assert.equal(paceOf(false, 0.3), 0.3, 'creeping on the hare: the creep');
  assert.equal(paceOf(true, 0.3), 0.3, 'creeping on the snail: still the creep, not slower');
  assert.equal(paceOf(true, 1), SLOW);
});

test('the heavy ball is a prize: away until he has won it, then at the mouth of the lane (dropping in the day he wins it), where the robot pushes it into the pins', async () => {
  const h = await lane();
  h.bot.reset([LAYOUT.lane.start.pos[0], 0.05, 15], Math.PI);           // the robot further back, behind the lane's mouth
  const i = h.toys.list.findIndex(e => e.toy.kind === 'heavyBall'), heavy = h.toys.list[i];
  assert.equal(i, 31, 'it comes after the 31 toys that were there before it: they keep their places (the throwing balls come after it)');
  assert.ok(heavy.away && !heavy.body.isEnabled(), 'not won yet: away, out of the physics');
  const limbs = createLimbs(h.bot, h.built, STEP), grab = createGrab(h.w, h.bot, h.built, limbs, h.toys.list);
  const feats = createFeats({ bot: h.bot, built: h.built, toys: h.toys.list, grab, layout: LAYOUT, step: STEP });
  for (let k = 0; k < 2 * SECOND; k++) { h.step(0, 0, false); grab.step(); feats.step({ planet: 'earth' }); }
  assert.ok(h.toys.still, 'with it away the hall still falls asleep');
  h.toys.prizes(['heavyBall']);
  h.toys.tidy();
  assert.ok(!heavy.away && heavy.body.isEnabled(), 'won: in the hall');
  const p = heavy.body.translation();
  assert.ok(Math.abs(p.x - LAYOUT.lane.start.pos[0]) < 0.01 && p.z < LAYOUT.lane.start.pos[2], `at the lane's mouth, ahead of the lane's start (${p.x}, ${p.z})`);
  // the day he wins it, it drops in from above its spot (D-126) and comes to rest on it, in under a second
  const fell = h.toys.dropIn('heavyBall', 10);
  assert.ok(fell === heavy.body && fell.translation().y > 10, 'dropped in from high over its spot');
  let landed = -1;
  for (let k = 0; k < 2 * SECOND && landed < 0; k++) { h.step(0, 0, false); if (fell.translation().y < heavy.toy.pos[1] + 0.15) landed = k / SECOND; }
  for (let k = 0; k < 2 * SECOND; k++) h.step(0, 0, false);
  const rest = fell.translation();
  assert.ok(landed > 0 && landed < 1 && Math.hypot(rest.x - p.x, rest.z - p.z) < 0.5, `it lands on its spot (after ${landed} s, ${rest.x.toFixed(2)}, ${rest.z.toFixed(2)})`);
  assert.equal(h.toys.dropIn('ball', 10), null, 'only a prize drops in');
  for (let k = 0; k < 1.3 * SECOND; k++) h.step(1, 0, false);           // the robot drives down the lane into it
  for (let k = 0; k < 8 * SECOND; k++) h.step(0, 0, false);
  const pins = h.toys.list.filter(e => e.toy.kind === 'pin');
  const down = pins.filter(e => upness(e.body) < KNOCKED).length;
  assert.ok(down >= 5, `it ploughed into the pins (${down})`);
  h.toys.prizes([]);
  h.toys.tidy();
  assert.ok(heavy.away, 'a lesson that sets out no heavy ball puts it away again');
  h.w.dispose();
});

test('a pin leaning on another, or lying on its belly, comes to rest instead of rocking on', async () => {
  const w = await createWorld();
  w.addStatics(LAYOUT.statics);
  const reports = [], toys = addToys(w, LAYOUT.toys, LAYOUT.goal, (code, detail) => reports.push(code + detail));
  const pins = toys.list.filter(e => e.toy.kind === 'pin');
  // the head pin tipped back onto the two behind it, and a back-row pin laid on its side
  const [x, , z] = pins[0].toy.pos;
  pins[0].body.setTranslation({ x, y: 1.6, z: z - 0.9 }, true);
  pins[0].body.setRotation({ x: -Math.sin(0.45), y: 0, z: 0, w: Math.cos(0.45) }, true);
  const [bx, , bz] = pins[9].toy.pos;
  pins[9].body.setTranslation({ x: bx + 1, y: 0.6, z: bz }, true);
  pins[9].body.setRotation({ x: 0, y: 0, z: Math.sin(Math.PI / 4), w: Math.cos(Math.PI / 4) }, true);
  let asleep = -1;
  for (let k = 0; k < 10 * SECOND && asleep < 0; k++) { w.step(); toys.step(k); if (toys.still) asleep = k / SECOND; }
  assert.ok(asleep >= 0 && asleep < 6, `everything lies still within a few seconds (${asleep} s)`);
  toys.tidy();
  for (let k = 0; k < 2 * SECOND; k++) { w.step(); toys.step(k); }
  assert.ok(pins.every(e => upness(e.body) > 0.99) && toys.still && reports.length === 0, 'tidied: every pin stands again, asleep');
  w.dispose();
});
