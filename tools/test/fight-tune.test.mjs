/* Unit tests for how fights are tuned (fight-tune: D-128's calls, D-156's "Flippi bouts are very short"), all in Node:
   - bouts last: over a round-robin of the opponents and his builds the middle bout is at least 8 s (a clinch no longer drags it out), hardly any is over
     in 5 s, and no plain build wins more than about 60 % (65 % allowed for the few bouts) – a thought-through one (a
     Lóð, a Brynja, Flippi on a Hleðslupakki) does better, but never wins nearly everything – nor loses nearly all (at least 15 %: the plain starter against all the others, counters and the strongest Flippi included, wins about a fifth);
   - the counters work against Flippi: the plain robots mostly lose, with more wheels or a Lóð (or Brynja + Lóð for
     Kubbur) they win about half or more;
   - a Lóð never costs him the match against Krabbi (it was 6–6 → 3–9);
   - four wheels are strong, not unbeatable: Krabbi's claw drags a heavy robot the slower the heavier it is (a smooth pull
     by weight ratio, no weight where it suddenly can't be dragged), so a plain four-wheeler no longer beats Krabbi every
     time, and a starter with a Lóð gets the better of it;
   - Hannes's tip for a Brynja alone, flipped from the side, is the Lóð;
   - everything stays replayable: the same seed gives the same bout, also Flippi's opening and its flips. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { boutFacts, tipFor } from '../../src/arena/tips.js';
import { capabilities } from '../../src/arena/read.js';
import { buildRobot } from '../../src/parts/build.js';
import { T } from '../../src/text/is.js';
import { digIn } from '../../src/arena/brain.js';
import { robotByName, runBout, table, tourney, median } from '../fight.mjs';

/** Wins of robot `name` against `foe` over `n` bouts. */
async function wins(name, foe, n) {
  const [row] = await table([name], [foe], n);
  return row.cells[0].wins;
}

test('bouts last: the middle one is 8 s or more, hardly any is over in 5 s, and no build wins nearly everything', async () => {
  const pool = ['kubbur', 'krabbi', 'flippi', 'flippi@power-pack', 'starter', 'starter+lod', 'starter+brynja', 'strongArm'];
  const { rows, seconds } = await tourney(pool, 4), short = seconds.filter(s => s < 5).length / seconds.length;
  console.log(`  ${seconds.length} bouts: the middle one lasts ${median(seconds).toFixed(1)} s, ${(short * 100).toFixed(0)} % are over in 5 s`);
  for (const r of rows) console.log(`  ${r.name.padEnd(18)} wins ${(r.wins / r.bouts * 100).toFixed(0)} %, its bouts last ${median(r.seconds).toFixed(1)} s`);
  assert.ok(median(seconds) >= 8, `the middle bout lasts at least 8 s (${median(seconds).toFixed(1)} s)`);
  assert.ok(short <= 0.2, `at most one bout in five is over in 5 s (${(short * 100).toFixed(0)} %)`);
  for (const r of rows) {
    const thought = /lod|brynja|power-pack/.test(r.name);        // built against something: allowed to be good
    assert.ok(r.wins / r.bouts <= (thought ? 0.75 : 0.65), `${r.name} doesn't win nearly everything (${r.wins} of ${r.bouts})`);
    assert.ok(r.wins / r.bouts >= 0.15, `${r.name} has a chance (${r.wins} of ${r.bouts})`);
  }
});

test('the counters work against Flippi: plain robots mostly lose, with more wheels or a Lóð they win at least half', async () => {
  const n = 12, got = {};
  for (const name of ['kubbur', 'kubbur+wheels', 'kubbur+brynja+lod', 'starter', 'starter+lod']) got[name] = await wins(name, 'flippi', n);
  console.log(`  against Flippi, ${n} bouts: ${JSON.stringify(got)}`);
  assert.ok(got.kubbur <= n / 2 - 2, `Kubbur plain loses (${got.kubbur} of ${n})`);
  assert.ok(got['kubbur+wheels'] >= n / 2, `Kubbur with more wheels wins at least half (${got['kubbur+wheels']})`);
  assert.ok(got['kubbur+brynja+lod'] >= n / 2 - 1, `Kubbur with Brynja and Lóð wins about half (${got['kubbur+brynja+lod']})`);   // (47 % over 36 bouts)
  assert.ok(got.starter <= n / 2, `his plain starter doesn't win most (${got.starter} of ${n})`);
  assert.ok(got['starter+lod'] >= n / 2 && got['starter+lod'] > got.starter, `the starter with a Lóð wins at least half and more than plain (${got['starter+lod']} > ${got.starter})`);
});

test('a Lóð never costs him the match against Krabbi: at least 5 of 12, and not far under the plain starter', async () => {
  const plain = await wins('starter', 'krabbi', 12), weighted = await wins('starter+lod', 'krabbi', 12);
  console.log(`  against Krabbi, 12 bouts: plain starter ${plain}, with Lóð ${weighted}`);
  assert.ok(weighted >= 5, `the starter with a Lóð wins at least 5 of 12 (${weighted})`);
  assert.ok(weighted >= plain - 3, 'a Lóð costs speed, not the match');
});

test('four wheels are strong, not unbeatable: Krabbi can drag a plain four-wheeler, a starter with a Lóð beats it, the starter on four wheels still wins', async () => {
  const n = 12, plain = await wins('kubbur+wheels', 'krabbi', n), lod = await wins('starter+lod', 'kubbur+wheels', n);
  const starter = await wins('starter+wheels', 'krabbi', n);
  console.log(`  four wheels against Krabbi, ${n} bouts: plain four-wheeler ${plain}, starter on four wheels ${starter}; a Lóð starter against the four-wheeler ${lod}`);
  assert.ok(plain <= 8, `Krabbi wins at least a third of the bouts against a plain four-wheeler (${plain} of ${n})`);
  assert.ok(lod >= n / 2, `the starter with a Lóð beats the plain four-wheeler (${lod} of ${n})`);
  assert.ok(starter >= n / 2, `the starter on four wheels still beats Krabbi (${starter} of ${n})`);
});

test('a heavier robot is dragged a little slower, never suddenly not at all: the pull-back grows smoothly with the weight ratio', () => {
  const at = r => digIn(r), step = 0.01;
  assert.equal(at(1), 0, 'a robot as heavy as the claw robot (or lighter) does not dig in: it wriggles');
  assert.ok(at(3) === 1 && at(2) === 1, 'a much heavier robot digs in fully, and no more');
  let biggest = 0;
  for (let r = 0.5; r < 3; r += step) {
    assert.ok(at(r + step) >= at(r), `never less for a heavier robot (${r.toFixed(2)})`);
    biggest = Math.max(biggest, at(r + step) - at(r));
  }
  assert.ok(biggest < 0.05, `no cliff: the pull-back grows at most ${(biggest * 100).toFixed(1)} % of its full value per 0.01 of weight ratio`);
  const mass = name => capabilities(buildRobot(robotByName(name).data, () => {}), { joints: { arm: [], claw: [] } }).mass;
  const [krabbi, four, starter4, lod] = ['krabbi', 'kubbur+wheels', 'starter+wheels', 'starter+lod'].map(mass);
  assert.ok(at(four / krabbi) > 0 && at(four / krabbi) < at(starter4 / krabbi) && at(starter4 / krabbi) < at(lod / krabbi), 'Kubbur on four wheels, the starter on four wheels, the starter with a Lóð: each a little harder to drag');
});

test('the tip for a Brynja alone, flipped from the side, is the Lóð', () => {
  const sheet = name => capabilities(buildRobot(robotByName(name).data, () => {}), { joints: { arm: [], claw: [] } });
  const sheets = [sheet('starter+brynja'), sheet('flippi@power-pack')];
  const log = [{ tick: 90, robot: 1, kind: 'snap', side: 'side' }, { tick: 100, robot: 0, kind: 'fx', fx: 'flipped', on: true }];
  const result = { winner: 1, how: 'out' };
  assert.ok(boutFacts(log, result, sheets, 0).armourFront, 'it has a Brynja on its front');
  const tip = tipFor(log, result, sheets, 0);
  assert.equal(tip?.key, 'tipLow', 'Hannes points at the Lóð');
  assert.match(T.hannesSays.tipLow, /Þungur/, 'the words say heavy and low');
});

test('the same seed gives the same bout also with the opening and the flips; another seed another', async () => {
  const a = robotByName('starter'), b = robotByName('flippi@power-pack'), builts = [buildRobot(a.data, () => {}), buildRobot(b.data, () => {})];
  const first = await runBout(builts, [a.style, b.style], 5), again = await runBout(builts, [a.style, b.style], 5), other = await runBout(builts, [a.style, b.style], 6);
  for (const r of [first, again, other]) r.bout.dispose();
  assert.equal(again.poses, first.poses, 'the same poses all the way through');
  assert.equal(JSON.stringify(again.bout.log), JSON.stringify(first.bout.log), 'the same log');
  assert.notEqual(other.poses, first.poses, 'another seed: another bout');
});
