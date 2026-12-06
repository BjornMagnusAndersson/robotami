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
import { castOf, createShowClock, mirrored, PARTS, PLAY, ORDER } from '../../src/logic/show.js';
import { DANCES } from '../../src/logic/dances.js';
import { LAYOUT } from '../../src/scenes/theatre.js';
import { NOTES } from '../../src/core/sound.js';
import { GEMS } from '../../src/gfx/paint.js';

const spare = EXAMPLES.hannes();
const row = [{ b: 'forward', squares: 1 }, { b: 'turn', dir: 'left', amount: 'quarter' }, { b: 'forward', squares: 1 }, { b: 'turn', dir: 'left', amount: 'quarter' }];

test('the cast: his robot and Hannes\'s when he has one; his rows, or the dance – a pair of dancers mirrored', () => {
  const mine = starterRobot();
  const alone = castOf({ pad: mine, robots: [], rows: {}, spare, canPlay: canBuild });
  assert.deepEqual(alone.map(p => p.robot.id), ['starter', spare.id]);
  assert.ok(alone.every(p => p.dance && p.beat === DANCES[0].beat));
  assert.deepEqual(alone[1].blocks, mirrored(DANCES[0].blocks), 'the second dancer dances the mirror image');
  assert.equal(JSON.stringify(mirrored(mirrored(DANCES[0].blocks))), JSON.stringify(DANCES[0].blocks));

  const b = { ...starterRobot(), id: 'b' }, c = { ...starterRobot(), id: 'c' };
  const three = castOf({ pad: mine, robots: [mine, b, c], rows: { c: row }, spare, canPlay: canBuild });
  assert.deepEqual(three.map(p => p.robot.id), ['starter', 'c'], 'the second is one with a row of its own');
  assert.deepEqual(three[1].blocks, row);
  assert.equal(three[1].beat, 0);
  assert.equal(three[0].blocks, DANCES[0].blocks, 'a lone dancer dances it as it is');

  const long = Array.from({ length: 30 }, () => ({ b: 'wait', beats: 1 }));
  const cut = castOf({ pad: mine, robots: [mine], rows: { starter: long }, spare, canPlay: canBuild });
  assert.equal(cut[0].blocks.length, 12, 'as much of his row as the brain remembers (Heili: 12)');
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
 * dipped its nose), where each ended, notes and lights, error codes.
 */
async function playShow(cast, rounds = 1) {
  const w = await createWorld();
  w.addStatics(LAYOUT.statics);
  const notes = [], lights = [], reports = [];
  const stage = createShowStage({
    w, STEP, statics: LAYOUT.statics, marks: LAYOUT.marks,
    players: cast.map(p => ({ built: buildRobot(p.robot, () => {}), blocks: p.blocks, beat: p.beat })),
    hooks: {
      lights: (i, c) => Object.hasOwn(GEMS, c) && lights.push([i, c]) > 0,
      beep: (i, n) => Object.hasOwn(NOTES, n) && notes.push([i, n, stage.clock.tick]) > 0,
      say: () => true,
    },
    report: (code, detail) => reports.push(`${code} ${detail}`),
  });
  const out = [];
  for (let round = 0; round < rounds; round++) {
    if (round) stage.restart();
    const parts = {}, up = [1, 1], far = [0, 0], nose = [0, 0], start = [];
    let wild = false;
    for (let n = 0; n < 60 / STEP && stage.clock.part !== 'over'; n++) {
      if (stage.clock.began) parts[stage.clock.part] = stage.clock.tick;
      stage.step();
      stage.players.forEach((p, i) => {
        const r = p.bot.main.rotation(), at = { x: 0, z: 0 };
        p.bot.standing(at);
        if (stage.clock.part === 'opening' && !start[i]) start[i] = at;
        up[i] = Math.min(up[i], 1 - 2 * (r.x * r.x + r.z * r.z));
        if (start[i]) far[i] = Math.max(far[i], Math.hypot(at.x - start[i].x, at.z - start[i].z));
        const pitch = Math.asin(Math.max(-1, Math.min(1, 2 * (r.w * r.x - r.y * r.z)))) * 180 / Math.PI;   // nose down > 0
        if (stage.clock.part === 'bowing') nose[i] = Math.max(nose[i], pitch);
        wild ||= p.bot.isWild();
      });
    }
    for (let n = 0; n < 1 / STEP; n++) stage.step();                 // (over: they come to rest)
    const end = stage.players.map(p => { const at = { x: 0, z: 0 }; p.bot.standing(at); return at; });
    out.push({ parts, up, far, nose, start, end, wild, tick: stage.clock.tick });
  }
  w.dispose();
  return { rounds: out, notes, lights, reports };
}

test('a show: his starter and Hannes\'s robot dance as a mirrored pair, bow and end back on their marks – twice the same', async () => {
  const cast = castOf({ pad: starterRobot(), robots: [], rows: {}, spare, canPlay: canBuild });
  const a = await playShow(cast, 2);
  for (const [i, r] of a.rounds.entries()) {
    const secs = r.tick * STEP;
    console.log(`  show ${i + 1}: ${secs.toFixed(1)} s (playing from ${(r.parts.playing * STEP).toFixed(1)} s, bow at ${(r.parts.bowing * STEP).toFixed(1)} s); ` +
      `nods ${r.nose.map(d => d.toFixed(1) + '°').join(' / ')}, most leaned ${r.up.map(u => u.toFixed(3)).join(' / ')}, furthest ${r.far.map(f => f.toFixed(2)).join(' / ')} units`);
    assert.ok(!r.wild, 'nothing goes wild');
    assert.ok(secs > 20 && secs < 45, `a show lasts about half a minute (${secs.toFixed(1)} s)`);
    assert.ok(r.parts.playing * STEP < 5, 'the robots start playing within 5 s of the tap');
    for (let k = 0; k < 2; k++) {
      assert.ok(r.up[k] > 0.75, `robot ${k} never tips over (most leaned ${r.up[k].toFixed(3)})`);
      assert.ok(r.nose[k] > 4, `robot ${k} bows: its nose dips (${r.nose[k].toFixed(1)}°)`);
      assert.ok(r.far[k] < 6, `robot ${k} stays near its mark (${r.far[k].toFixed(2)})`);
      assert.ok(Math.hypot(r.end[k].x - r.start[k].x, r.end[k].z - r.start[k].z) < 0.5, `robot ${k} ends near its mark`);
    }
  }
  assert.ok(a.rounds[1].start.every((s, k) => Math.hypot(s.x - a.rounds[0].start[k].x, s.z - a.rounds[0].start[k].z) < 0.05), 'the next show starts on the marks again');
  assert.deepEqual(a.reports, [], 'every block is one the runner knows');
  assert.ok(a.notes.length > 20 && a.lights.length > 6, 'with notes and lights');
  const b = await playShow(cast, 1);
  assert.deepEqual(b.rounds[0], a.rounds[0], 'the same show plays out exactly the same');
});

test('a show with his own row: it drives off its mark and the dance goes on beside it; a long drive stops at the footlights', async () => {
  const dash = [{ b: 'forward', squares: 8 }];
  const cast = castOf({ pad: starterRobot(), robots: [{ ...starterRobot(), id: 'b' }], rows: { b: dash }, spare, canPlay: canBuild });
  const { rounds: [r], reports } = await playShow(cast);
  console.log(`  dash: ${(r.tick * STEP).toFixed(1)} s, it went ${r.far[1].toFixed(2)} units and stopped at z ${r.end[1].z.toFixed(2)}`);
  assert.ok(!r.wild);
  assert.ok(r.far[1] > 5, 'it drove forward');
  assert.ok(r.end[1].z < LAYOUT.stage.front, 'it is still on the stage: the footlights\' trough stopped it');
  assert.ok(r.up[1] > 0.6, 'it stays on its wheels');
  assert.deepEqual(reports, []);
});
