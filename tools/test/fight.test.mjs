/* Unit tests for the sumo bout (src/arena/bout.js) and its fight brains (src/arena/brain.js), all in Node – no browser:
   - a bout between his starter robot and Kubbur ends with a winner within the time cap, and the loser comes back to
     its corner whole and standing;
   - the same robots and seed give exactly the same bout (every pose, every hit), another seed another bout;
   - over many seeds the fight is fair but his robot is the favourite (about two in three), and bouts are worth
     watching: mostly ring-outs, short, with hits;
   - weird robots (the fuzz's) and a robot that can't move never break a bout: it always ends, nothing goes wild. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import * as physics from '../../src/sim/world.js';
import { buildRobot, disposeRobot } from '../../src/parts/build.js';
import { starterRobot } from '../../src/parts/starter.js';
import { ROSTER, FIRST_FOE } from '../../src/arena/roster.js';
import { createBout, BOUT } from '../../src/arena/bout.js';
import { RING, TOP, edgeOf } from '../../src/arena/ring.js';
import { randomRobot } from '../fuzz.mjs';

const CAP = BOUT.count + BOUT.fight + 1;               // no bout runs past this many steps

/** A problem logger that keeps what it was told. */
function logger() {
  const seen = [];
  const report = (code, detail) => { seen.push(`${code} ${detail}`); };
  return { seen, report };
}

/** His robot (robotData, default the starter) and the first opponent, built. */
function fighters(robotData = starterRobot(), report = () => {}) {
  return [buildRobot(robotData, report), buildRobot(ROSTER[FIRST_FOE].robot(), report)];
}

/**
 * Run one bout to its end (or the cap) and return { result, steps, hits, poses (a string of every body's pose every
 * 60 steps – the fingerprint for "the same bout") , bout } – the bout is left open (dispose it).
 */
async function runBout(builts, seed, report = () => {}) {
  const bout = await createBout({ physics, builts, styles: ['his', ROSTER[FIRST_FOE].style], seed, report });
  let hits = 0, poses = '';
  while (!bout.result && bout.tick < CAP) {
    hits += bout.step().length;
    if (bout.tick % 60 === 0) for (const bot of bout.bots) { const p = bot.main.translation(); poses += `${p.x.toFixed(4)},${p.y.toFixed(4)},${p.z.toFixed(4)};`; }
  }
  return { result: bout.result, steps: bout.tick, hits, poses, bout };
}

test('a bout between his robot and Kubbur ends with a winner within the time cap; the loser bounces back whole', async () => {
  const builts = fighters(), { result, steps, bout } = await runBout(builts, 1);
  console.log(`  winner ${result?.winner} by ${result?.how} after ${((steps - BOUT.count) / 60).toFixed(1)} s`);
  assert.ok(result, 'it has a result');
  assert.ok([0, 1].includes(result.winner) && ['out', 'ko', 'points'].includes(result.how), `a winner and a way (${JSON.stringify(result)})`);
  assert.ok(steps <= CAP, `within the cap (${steps} steps)`);
  // the loser is put back in the ring (the scene does it after the cheer): standing on the canvas in the corner furthest
  // from the winner, still
  const loser = 1 - result.winner, corner = bout.back(loser);
  for (let i = 0; i < 90; i++) bout.step();
  const s = bout.sights[loser], p = bout.bots[loser].main.translation(), w = bout.sights[result.winner];
  assert.ok(s.up > 0.95 && p.y > TOP - 0.2 && edgeOf(s.x, s.z) > 2, `back on its wheels in the ring (up ${s.up.toFixed(2)}, y ${p.y.toFixed(2)})`);
  assert.ok(Math.hypot(s.x - corner[0], s.z - corner[2]) < 2.5, 'in a corner');
  assert.ok(RING.all.every(c => Math.hypot(c.pos[0] - w.x, c.pos[2] - w.z) <= Math.hypot(corner[0] - w.x, corner[2] - w.z) + 1e-9), 'the one furthest from the winner');
  bout.dispose();
});

test('the same seed gives exactly the same bout, another seed another one', async () => {
  const builts = fighters();
  const a = await runBout(builts, 7), b = await runBout(builts, 7), c = await runBout(builts, 8);
  for (const r of [a, b, c]) r.bout.dispose();
  assert.deepEqual(b.result, a.result, 'the same result');
  assert.equal(b.hits, a.hits, 'the same hits');
  assert.equal(b.poses, a.poses, 'the same poses all the way through');
  assert.notEqual(c.poses, a.poses, 'another seed: another bout');
});

test('fair, with his robot the favourite: mostly ring-outs, short bouts, hits', async () => {
  const builts = fighters(), n = 16, wins = [0, 0], how = { out: 0, ko: 0, points: 0 };
  let seconds = 0, hits = 0;
  for (let seed = 100; seed < 100 + n; seed++) {
    const r = await runBout(builts, seed);
    r.bout.dispose();
    wins[r.result.winner]++; how[r.result.how]++;
    seconds += (r.result.tick - BOUT.count) / 60; hits += r.hits;
  }
  console.log(`  ${n} bouts: his robot won ${wins[0]}, Kubbur ${wins[1]}; ${JSON.stringify(how)}; ${(seconds / n).toFixed(1)} s and ${(hits / n).toFixed(1)} hits a bout`);
  assert.ok(wins[0] >= n * 0.45 && wins[0] <= n * 0.9, `his robot wins about two in three (${wins[0]} of ${n})`);
  assert.ok(how.out >= n * 0.6, `mostly ring-outs (${how.out} of ${n})`);
  assert.ok(seconds / n < 20, `a bout lasts under 20 s on average (${(seconds / n).toFixed(1)} s)`);
  assert.ok(hits >= n, 'at least a hit a bout on average (sparks to see)');
});

test('weird robots and a robot that cannot move never break a bout', async () => {
  const brainOnly = { id: 'lump', v: 1, name: '', parts: [{ n: 1, part: 'brain' }], wires: [] };
  const robots = [brainOnly, ...[3, 11, 27, 42, 58].map(k => randomRobot(`fight:${k}`).data)];
  for (const [i, data] of robots.entries()) {
    const log = logger(), builts = fighters(data, log.report), { result, steps, bout } = await runBout(builts, i, log.report);
    const numbers = bout.sights.every(s => [s.x, s.z, s.heading, s.up].every(Number.isFinite));
    console.log(`  robot ${i} (${data.parts.length} parts): winner ${result?.winner} by ${result?.how} after ${((steps - BOUT.count) / 60).toFixed(1)} s${log.seen.length ? ' – ' + log.seen.join(', ') : ''}`);
    assert.ok(result && steps <= CAP, `robot ${i}: the bout ends (${steps} steps)`);
    assert.ok(numbers, `robot ${i}: no broken numbers`);
    assert.ok(!log.seen.some(s => s.startsWith('RA-F02')), `robot ${i}: nothing went wild`);
    if (data === brainOnly) assert.deepEqual([result.winner, result.how], [1, 'out'], 'a robot that cannot move is pushed out');
    bout.dispose();
    for (const b of builts) disposeRobot(b.group);
  }
});
