/* Unit tests for a fight of rounds (src/arena/fight-rounds.js), all in Node:
   - a fight is up to three rounds, the first to win two wins it: 2 – 0 is over after round 2, 2 – 1 after round 3, and
     asking for another round after it is over is refused;
   - a whole fight replays from its one seed (every round, every line of every log), another seed gives another fight,
     and each round has its own seed (the rounds of one fight are not the same bout again);
   - only the round that ends the fight gets the winner's victory dance; a round in the middle is just a cheer;
   - what happens once per fight stays once per fight: playing rounds changes nothing in the save's fight count, belts or
     what the opponent has learnt – the fight's end does (a win, the belt, what he beat it with; a loss teaches nothing);
   - weird robots (the fuzz's) and a robot that cannot move play a whole fight without throwing, with the same bound as a bout. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import * as physics from '../../src/sim/world.js';
import { buildRobot, disposeRobot } from '../../src/parts/build.js';
import { createFight, fightOver, ROUNDS, roundSeed } from '../../src/arena/fight-rounds.js';
import { BOUT } from '../../src/arena/bout.js';
import { ROSTER } from '../../src/arena/roster.js';
import { answerFor, ANSWERS } from '../../src/arena/answers.js';
import { beltsOf } from '../../src/arena/belts.js';
import { freshState } from '../../src/core/save.js';
import { randomRobot } from '../fuzz.mjs';
import { robotByName, runFight } from '../fight.mjs';

/** His starter robot and Kubbur, built (the same builts serve fight after fight). */
function pair(a = 'starter', b = 'kubbur') {
  const A = robotByName(a), B = robotByName(b);
  return { A, B, builts: [buildRobot(A.data, () => {}), buildRobot(B.data, () => {})], styles: [A.style, B.style] };
}

/** One whole fight as plain data to compare: who won each round, how, when, and every line of its log. */
const print = f => JSON.stringify({ result: f.result, rounds: f.rounds });

/**
 * The first seed from `from` whose fight has `count` rounds and that `him` won or lost (null: either); returns its fight.
 * @param {number} count
 */
async function findFight(p, count, from = 0, him = null) {
  for (let seed = from; seed < from + 40; seed++) {
    const f = await runFight(p.builts, p.styles, seed);
    if (f.rounds.length === count && (him === null || (f.result.winner === 0) === him)) return { ...f, seed };
  }
  throw new Error(`no ${count}-round fight in 40 seeds`);
}

test('a fight is the first to win two rounds: 2 – 0 is over after round 2, 2 – 1 after round 3, then no more rounds', async () => {
  const p = pair();
  const short = await findFight(p, 2), long = await findFight(p, 3);
  assert.deepEqual(short.result.wins.slice().sort(), [0, 2], 'a 2 – 0 fight');
  assert.deepEqual(long.result.wins.slice().sort(), [1, 2], 'a 2 – 1 fight');
  assert.equal(short.result.rounds.length, 2);
  assert.equal(long.result.rounds.length, ROUNDS.most);
  assert.equal(long.rounds[2].winner, long.result.winner, 'round 3 decided it');
  assert.notEqual(long.rounds[0].winner, long.rounds[1].winner, 'a fight goes to round 3 only when the rounds were shared');
  assert.equal(long.result.how, long.rounds[2].how);

  const fight = await createFight({ physics, builts: p.builts, styles: p.styles, seed: short.seed });
  assert.equal(fight.round, 1);
  assert.deepEqual([fight.over, fight.result, fight.wins], [false, null, [0, 0]]);
  while (!fight.bout.result) fight.step();
  assert.deepEqual(fight.rounds, [short.rounds[0]].map(({ winner, how }) => ({ winner, how })), 'the round is counted in the step it is decided');
  assert.equal(fight.over, false, 'one round does not end a fight');
  await fight.next();
  assert.equal(fight.round, 2);
  assert.equal(fight.bout.result, null, 'a new round is a new bout: not decided yet');
  while (!fight.bout.result) fight.step();
  assert.ok(fight.over, 'two rounds won: over');
  assert.equal(fight.result.winner, short.result.winner);
  await assert.rejects(() => fight.next(), /next\(\)/, 'a fight that is over has no next round');
  fight.dispose();
});

test('a whole fight replays bit for bit from its seed, another seed gives another fight, and every round has its own seed', async () => {
  const p = pair(), long = await findFight(p, 3);
  const again = await runFight(p.builts, p.styles, long.seed);
  assert.equal(print(again), print(long), 'the same robots and seed: the same three rounds, line for line');
  const other = await runFight(p.builts, p.styles, long.seed + 1000);
  assert.notEqual(print(other), print(long), 'another seed, another fight');
  assert.equal(new Set([1, 2, 3].map(r => roundSeed(long.seed, r))).size, 3);
  assert.notEqual(JSON.stringify(long.rounds[0].log), JSON.stringify(long.rounds[1].log), 'round 2 is not round 1 again');
});

test('only the round that ends the fight gets the victory dance; a round in the middle is a cheer', async () => {
  const p = pair(), long = await findFight(p, 3);
  const fight = await createFight({ physics, builts: p.builts, styles: p.styles, seed: long.seed });
  /** Play the round in the ring to its end and a few seconds more, so a dance would show; returns the dance's notes. */
  const after = () => {
    while (!fight.bout.result) fight.step();
    for (let i = 0; i < BOUT.dance.most; i++) fight.step();
    return fight.bout.log.filter(e => e.kind === 'beep').length;
  };
  const cheers = () => fight.bout.log.filter(e => e.kind === 'show' && e.what === 'cheer').length;
  assert.equal(after(), 0, 'round 1 was not the end: no dance');
  assert.equal(cheers(), 1, '… only a cheer');
  await fight.next();
  assert.equal(after(), 0, 'round 2 (1 – 1 now) was not the end: no dance');
  await fight.next();
  assert.ok(after() > 0, 'round 3 ended the fight: the winner dances');
  fight.dispose();
});

test('the fight count, belts and what the opponent learns happen once per fight, not once per round', async () => {
  const p = pair(), win = await findFight(p, 3, 0, true);
  const record = freshState().fights, data = { ...p.A.data, id: 'rob1' };
  await runFight(p.builts, p.styles, win.seed);
  assert.deepEqual([record.won, record.belts, record.adapt.seen], [0, {}, {}], 'playing the rounds changes nothing in the save');

  assert.equal(fightOver(record, 'kubbur', data, false, false), false, 'a lost fight wins no belt');
  assert.deepEqual([record.won, record.adapt.seen], [0, {}], 'a loss counts no win and teaches the opponent nothing');
  assert.equal(fightOver(record, 'kubbur', data, true, false), true, 'the first won fight: the belt is new');
  assert.equal(record.won, 1, 'one win for the whole fight, not one for each round won');
  assert.deepEqual(beltsOf(record, 'rob1'), ['kubbur']);
  assert.ok(record.adapt.seen.kubbur, 'Kubbur saw what he won with');
  assert.deepEqual(answerFor(record.adapt, 'kubbur'), ANSWERS.kubbur[record.adapt.seen.kubbur] ?? { adds: [], hint: '' });
  assert.equal(fightOver(record, 'kubbur', data, true, false), false, 'the belt is won once');
  assert.equal(record.won, 2);
});

test('weird robots and one that cannot move play a whole fight to its end without throwing', async () => {
  const brainOnly = { id: 'lump', v: 1, name: '', parts: [{ n: 1, part: 'brain' }], wires: [] };
  for (const [i, data] of [brainOnly, ...[3, 27, 58].map(k => randomRobot(`fight:${k}`).data)].entries()) {
    const seen = [], foe = ROSTER.kubbur, builts = [buildRobot(data, (c, d) => seen.push(`${c} ${d}`)), buildRobot(foe.robot(), () => {})];
    const f = await runFight(builts, ['his', foe.style], i);
    console.log(`  robot ${i} (${data.parts.length} parts): ${f.rounds.map(r => `${r.winner ? 'foe' : 'his'} by ${r.how}`).join(', ')}`);
    assert.ok(f.result && f.rounds.length >= ROUNDS.need && f.rounds.length <= ROUNDS.most, `robot ${i}: the fight ends in 2 or 3 rounds`);
    assert.ok(f.rounds.every(r => r.seconds <= BOUT.fight / 60 + 0.1), `robot ${i}: no round runs past its time`);
    assert.ok(!seen.some(s => s.startsWith('RA-F02')), `robot ${i}: nothing went wild`);
    if (data === brainOnly) assert.deepEqual(f.result.wins, [0, 2], 'a robot that cannot move loses both rounds');
    for (const b of builts) disposeRobot(b.group);
  }
});
