/* Unit tests for the robot theatre's show (src/logic/show.js, src/sim/show.js): the cast, the show's clock on physics
   steps, and a whole show in real headless physics on the theatre's stage (src/scenes/theatre.js LAYOUT) – two
   robots play their programs side by side, bow, and are back on their marks for the next show. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { starterRobot } from '../../src/parts/starter.js';
import { EXAMPLES } from '../../src/learn/stage.js';
import { buildRobot } from '../../src/parts/build.js';
import { canBuild } from '../../src/workshop/garage.js';
import { createWorld, STEP } from '../../src/sim/world.js';
import { createShowStage } from '../../src/sim/show.js';
import { castOf, createShowClock, PARTS, PLAY, ORDER } from '../../src/logic/show.js';
import { duetActs, READY } from '../../src/logic/duet.js';
import { LAYOUT } from '../../src/scenes/theatre.js';
import { GEMS } from '../../src/gfx/paint.js';
import { LAYOUT as LAB } from '../../src/scenes/lab.js';
import { SQUARE } from '../../src/logic/run.js';
import { starterRig } from './rig.mjs';
import { BUILDS } from '../builds.mjs';

const spare = EXAMPLES.hannes();
const row = [{ b: 'forward', squares: 1 }, { b: 'turn', dir: 'left', amount: 'quarter' }, { b: 'forward', squares: 1 }, { b: 'turn', dir: 'left', amount: 'quarter' }];

test('the cast: his robot and Hannes\'s when he has one; the first show is the duet, then his rows – a robot without a row plays its part of the duet', () => {
  const mine = starterRobot(), duet = duetActs(READY);
  const first = castOf({ pad: mine, robots: [], rows: { starter: row }, spare, canPlay: canBuild, first: true });
  assert.deepEqual(first.map(p => p.robot.id), ['starter', spare.id]);
  assert.deepEqual(first.map(p => [p.blocks, ...p.then]), duet, 'the first show is the duet (two ready robots: with the high five), whatever his rows are');

  const alone = castOf({ pad: mine, robots: [], rows: {}, spare, canPlay: canBuild, first: false });
  assert.deepEqual(alone.map(p => [p.blocks, ...p.then]), duet, 'without rows of his own they play the two parts of the duet');

  const b = { ...starterRobot(), id: 'b' }, c = { ...starterRobot(), id: 'c' };
  const three = castOf({ pad: mine, robots: [mine, b, c], rows: { c: row }, spare, canPlay: canBuild, first: false });
  assert.deepEqual(three.map(p => p.robot.id), ['starter', 'c'], 'the second is one with a row of its own');
  assert.deepEqual(three[1].blocks, row, 'his row plays');
  assert.deepEqual([three[0].blocks, ...three[0].then], duetActs(null)[0], 'the one without a row plays the left part of the duet (a greeting: the other plays his own row)');
  assert.deepEqual(three[1].then, [], 'a row of his own has no acts after it');

  const long = Array.from({ length: 30 }, () => ({ b: 'wait', beats: 1 }));
  const short = castOf({ pad: mine, robots: [mine], rows: { starter: long }, spare, canPlay: canBuild, first: false });
  assert.equal(short[0].blocks.length, 12, 'as much of his row as the brain remembers (Heili: 12)');

  const odd = castOf({ pad: { ...BUILDS.plateCar(), id: 'plate' }, robots: [], rows: {}, spare, canPlay: canBuild, first: true });
  assert.deepEqual(odd.map(p => [p.blocks, ...p.then]), duetActs(null), 'a robot without an arm: a greeting instead of the high five');
});

test('the show\'s clock: every part in order, playing until the programs are done (at least a moment, at most 40 s)', () => {
  const clock = createShowClock(), seen = [];
  let doneAt = 200, steps = 0;
  while (clock.part !== 'over' && steps < 10000) {
    if (clock.began) seen.push([clock.part, clock.tick]);
    clock.step(clock.part === 'playing' && clock.steps >= doneAt);
    steps++;
  }
  assert.deepEqual(seen.map(s => s[0]), ORDER.slice(0, -1));
  const at = Object.fromEntries(seen);
  assert.equal(at.opening, PARTS.dark);
  assert.equal(at.finding - at.opening, PARTS.opening);
  assert.equal(at.bowing - at.playing, doneAt + 1, 'playing ends the step after the programs are done');
  assert.equal(clock.k, 1);

  clock.restart();
  assert.equal(clock.part, 'dark');
  assert.ok(clock.began);
  for (let i = 0; i < PARTS.dark + PARTS.opening + PARTS.finding; i++) clock.step(false);
  assert.equal(clock.part, 'playing');
  for (let i = 0; i < PLAY.most; i++) clock.step(false);
  assert.equal(clock.part, 'bowing', 'a program that never ends is stopped after 40 s');
  clock.restart();
  for (let i = 0; i < PARTS.dark + PARTS.opening + PARTS.finding; i++) clock.step(true);
  for (let i = 0; i < 5; i++) clock.step(true);
  assert.equal(clock.part, 'playing', 'a program that is over at once still plays a moment');
});

/**
 * A whole show in headless physics with this cast: two robots on the stage's marks. Returns what happened: the parts'
 * first steps, the most each robot leaned (lowest "up"), how far each went from its mark, the nod (the most each
 * dipped its nose), where each ended and where each stood when the bow began (the curtains close soon after), the bow's
 * lights, error codes, and the guard's calls: [robot, reason, the part it was in].
 */
async function playShow(cast, rounds = 1) {
  const w = await createWorld();
  w.addStatics(LAYOUT.statics);
  const lights = [], reports = [], guards = [];
  const stage = createShowStage({
    w, STEP, grid: LAYOUT.grid, statics: LAYOUT.statics, marks: LAYOUT.marks,
    players: cast.map(p => ({ built: buildRobot(p.robot, () => {}), blocks: p.blocks, then: p.then })),
    hooks: {
      lights: (i, c) => Object.hasOwn(GEMS, c) && lights.push([i, c]) > 0,
      say: () => true,
      guard: (i, reason) => guards.push([i, reason, stage.clock.part]),
    },
    report: (code, detail) => reports.push(`${code} ${detail}`),
  });
  const out = [];
  for (let round = 0; round < rounds; round++) {
    if (round) stage.restart();
    const parts = {}, up = [1, 1], far = [0, 0], nose = [0, 0], start = [], bow = [];
    let wild = false;
    for (let n = 0; n < 60 / STEP && stage.clock.part !== 'over'; n++) {
      if (stage.clock.began) parts[stage.clock.part] = stage.clock.tick;
      stage.step();
      stage.players.forEach((p, i) => {
        const r = p.bot.main.rotation(), at = { x: 0, z: 0 };
        p.bot.standing(at);
        if (stage.clock.part === 'opening' && !start[i]) start[i] = at;
        if (stage.clock.part === 'bowing' && !bow[i]) bow[i] = at;
        up[i] = Math.min(up[i], 1 - 2 * (r.x * r.x + r.z * r.z));
        if (start[i]) far[i] = Math.max(far[i], Math.hypot(at.x - start[i].x, at.z - start[i].z));
        const pitch = Math.asin(Math.max(-1, Math.min(1, 2 * (r.w * r.x - r.y * r.z)))) * 180 / Math.PI;   // nose down > 0
        if (stage.clock.part === 'bowing') nose[i] = Math.max(nose[i], pitch);
        wild ||= p.bot.isWild();
      });
    }
    for (let n = 0; n < 1 / STEP; n++) stage.step();                 // (over: they come to rest)
    const end = stage.players.map(p => { const at = { x: 0, z: 0 }; p.bot.standing(at); return at; });
    out.push({ parts, up, far, nose, start, bow, end, wild, tick: stage.clock.tick });
  }
  w.dispose();
  return { rounds: out, lights, reports, guards };
}

test('the first show: his starter and Hannes\'s robot play the duet, bow and stand side by side – twice the same', async () => {
  const cast = castOf({ pad: starterRobot(), robots: [], rows: {}, spare, canPlay: canBuild, first: true });
  const a = await playShow(cast, 2);
  for (const [i, r] of a.rounds.entries()) {
    const secs = r.tick * STEP;
    console.log(`  show ${i + 1}: ${secs.toFixed(1)} s (playing from ${(r.parts.playing * STEP).toFixed(1)} s, bow at ${(r.parts.bowing * STEP).toFixed(1)} s); ` +
      `nods ${r.nose.map(d => d.toFixed(1) + '°').join(' / ')}, most leaned ${r.up.map(u => u.toFixed(3)).join(' / ')}`);
    assert.ok(!r.wild, 'nothing goes wild');
    assert.ok(secs > 25 && secs < 45, `a show lasts about half a minute (${secs.toFixed(1)} s)`);
    assert.ok(r.parts.playing * STEP < 5, 'the robots start playing within 5 s of the tap');
    for (let k = 0; k < 2; k++) {
      assert.ok(r.up[k] > 0.75, `robot ${k} never tips over (most leaned ${r.up[k].toFixed(3)})`);
      assert.ok(r.nose[k] > 4, `robot ${k} bows: its nose dips (${r.nose[k].toFixed(1)}°)`);
      assert.ok(Math.abs(Math.abs(r.end[k].x) - 4) < 1, `robot ${k} ends in column ±2 (${r.end[k].x.toFixed(2)})`);
    }
    assert.ok(r.end[0].x > 0 && r.end[1].x < 0, 'the two have swapped sides');
  }
  assert.ok(a.rounds[1].start.every((s, k) => Math.hypot(s.x - a.rounds[0].start[k].x, s.z - a.rounds[0].start[k].z) < 0.05), 'the next show starts on the marks again');
  assert.deepEqual(a.reports, [], 'every block is one the runner knows');
  assert.deepEqual(a.guards, [], 'the guard never has to step in');
  assert.ok(a.lights.length >= 2, 'the bow light');
  const b = await playShow(cast, 1);
  assert.deepEqual(b.rounds[0], a.rounds[0], 'the same show plays out exactly the same');
});


/** A cast whose second robot plays this row (the first one stands still, so the duet's walking does not come into it). */
const withRow = blocks => castOf({ pad: starterRobot(), robots: [{ ...starterRobot(), id: 'b' }], rows: { starter: [{ b: 'wait', beats: 2 }], b: blocks }, spare, canPlay: canBuild, first: false });
/** How far robot i is from its mark, in units. */
const fromMark = (r, i, where) => Math.hypot(where[i].x - r.start[i].x, where[i].z - r.start[i].z);

test('a row that drives off the front: it stops at the rim, is carried back to its mark before the bow, Hannes is told once', async () => {
  const { rounds: [r], reports, guards } = await playShow(withRow([{ b: 'forward', squares: 5 }, { b: 'forward', squares: 5 }]));
  console.log(`  dash: ${(r.tick * STEP).toFixed(1)} s, it went ${r.far[1].toFixed(2)} units, bow at ${fromMark(r, 1, r.bow).toFixed(2)} from its mark`);
  assert.ok(!r.wild);
  assert.ok(r.far[1] > 8, 'it drove forward across the grid first');
  assert.deepEqual(guards, [[1, 'wall', 'playing']], 'the guard brought it back once, at the wall, and said so once');
  assert.ok(fromMark(r, 1, r.bow) < 0.6, 'it stands on its mark when the bow begins (before the curtains close)');
  assert.ok(fromMark(r, 1, r.end) < 0.6 && r.up[1] > -0.5, 'and ends there');
  assert.deepEqual(reports, []);
});

test('a row that drives into a corner: the guard says corner and the robot is back on its mark, upright, at the bow', async () => {
  const row = [{ b: 'forward', squares: 5 }, { b: 'forward', squares: 1 }, { b: 'turn', dir: 'left', amount: 'quarter' }, { b: 'forward', squares: 5 }];
  const { rounds: [r], guards } = await playShow(withRow(row));
  assert.deepEqual(guards, [[1, 'corner', 'playing']]);
  assert.ok(fromMark(r, 1, r.bow) < 0.6, `it is on its mark when the bow begins (${fromMark(r, 1, r.bow).toFixed(2)})`);
  assert.ok(r.nose[1] > 4, 'and it still bows');
});

test('a row that stays on the grid is never guarded', async () => {
  const { guards } = await playShow(withRow([{ b: 'forward', squares: 2 }, { b: 'turn', dir: 'right', amount: 'quarter' }, { b: 'forward', squares: 1 }]));
  assert.deepEqual(guards, []);
});

test('a lab row plays the same on the stage: ⬆⬆↻⬆ ends on the same square (the lab, turned half way round)', async () => {
  const row = [{ b: 'forward', squares: 2 }, { b: 'turn', dir: 'right', amount: 'quarter' }, { b: 'forward', squares: 1 }];
  const lab = await starterRig({ statics: LAB.statics, pos: LAB.spawn.pos, yaw: LAB.spawn.yaw });
  const from = lab.pose();
  lab.run(row);
  const to = lab.pose(), across = (to.x - from.x) / SQUARE, along = (to.z - from.z) / SQUARE;
  const { rounds: [r], guards } = await playShow(withRow(row));
  const x = (r.bow[1].x - r.start[1].x) / SQUARE, z = (r.bow[1].z - r.start[1].z) / SQUARE;
  console.log(`  lab: ${across.toFixed(2)} across, ${along.toFixed(2)} along; stage: ${x.toFixed(2)}, ${z.toFixed(2)} (turned half way round)`);
  assert.ok(Math.abs(across + x) < 0.25 && Math.abs(along + z) < 0.25, 'one ⬆ is one square on the stage as in the lab');
  assert.deepEqual(guards, []);
});

test('a robot thrown off the stage is brought back to its mark and Hannes says why, once', async () => {
  const w = await createWorld();
  w.addStatics(LAYOUT.statics);
  const guards = [];
  const cast = withRow([{ b: 'wait', beats: 20 }]);
  const stage = createShowStage({
    w, STEP, grid: LAYOUT.grid, statics: LAYOUT.statics, marks: LAYOUT.marks,
    players: cast.map(p => ({ built: buildRobot(p.robot, () => {}), blocks: p.blocks, then: p.then })),
    hooks: { lights: () => true, say: () => true, guard: (i, reason) => guards.push([i, reason]) },
    report: () => {},
  });
  const [, b] = stage.players, at = { x: 0, z: 0 }, toss = { x: 30, y: 6, z: -4 };
  while (stage.clock.part !== 'playing') stage.step();
  for (let n = 0; n < 5; n++) { b.bot.carry(toss, b.bot.main.rotation(), STEP); stage.step(); }   // (somebody throws it off the stage)
  while (stage.clock.part === 'playing') stage.step();
  b.bot.standing(at);
  assert.deepEqual(guards, [[1, 'off']]);
  assert.ok(Math.hypot(at.x - b.mark.pos[0], at.z - b.mark.pos[2]) < 0.6, 'it is back on its mark when the bow begins');
  w.dispose();
});

test('a robot that lies on its side is set upright on its mark and Hannes says why, once', async () => {
  const w = await createWorld();
  w.addStatics(LAYOUT.statics);
  const guards = [];
  const cast = withRow([{ b: 'wait', beats: 20 }]);
  const stage = createShowStage({
    w, STEP, grid: LAYOUT.grid, statics: LAYOUT.statics, marks: LAYOUT.marks,
    players: cast.map(p => ({ built: buildRobot(p.robot, () => {}), blocks: p.blocks, then: p.then })),
    hooks: { lights: () => true, say: () => true, guard: (i, reason) => guards.push([i, reason]) },
    report: () => {},
  });
  const [, b] = stage.players, at = { x: 0, z: 0 }, side = { x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 };
  while (stage.clock.part !== 'playing') stage.step();
  const here = b.bot.main.translation();
  for (let n = 0; n < 90; n++) { b.bot.carry({ x: here.x, y: 1.5, z: here.z }, side, STEP); stage.step(); }   // (somebody tips it onto its side and holds it there)
  while (stage.clock.part === 'playing') stage.step();
  b.bot.standing(at);
  const r = b.bot.main.rotation();
  assert.deepEqual(guards, [[1, 'tipped']]);
  assert.ok(1 - 2 * (r.x * r.x + r.z * r.z) > 0.9, 'it is upright again');
  assert.ok(Math.hypot(at.x - b.mark.pos[0], at.z - b.mark.pos[2]) < 0.6, 'it is back on its mark when the bow begins');
  w.dispose();
});

test('acts: the next act begins on the same step for both robots, only once both have finished the one before', async () => {
  const w = await createWorld();
  w.addStatics(LAYOUT.statics);
  const starts = [];
  const act = line => [{ b: 'say', line }];
  const mine = [{ robot: starterRobot(), blocks: [{ b: 'wait', beats: 1 }], then: [act('hi'), act('yay')] }, { robot: { ...starterRobot(), id: 'b' }, blocks: [{ b: 'wait', beats: 8 }], then: [act('wow')] }];
  const stage = createShowStage({
    w, STEP, grid: LAYOUT.grid, statics: LAYOUT.statics, marks: LAYOUT.marks,
    players: mine.map(p => ({ built: buildRobot(p.robot, () => {}), blocks: p.blocks, then: p.then })),
    hooks: { lights: () => true, say: (i, line) => starts.push([i, line, stage.clock.steps, stage.act]) > 0 },
    report: () => {},
  });
  while (stage.clock.part !== 'playing') stage.step();
  assert.equal(stage.act, 0, 'the show starts in its first act');
  while (stage.clock.part === 'playing') stage.step();
  assert.deepEqual(starts.map(s => s.slice(0, 2)), [[0, 'hi'], [1, 'wow'], [0, 'yay']], 'the second act says its lines; the first robot goes on to the third alone');
  assert.equal(starts[0][2], starts[1][2], 'both robots start act 2 on the same step');
  assert.ok(starts[0][2] > 4 * 60 - 5, 'only after the slower robot (4 s) was done');
  assert.equal(stage.act, 2);
  w.dispose();
});
