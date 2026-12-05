/* Unit tests for the sumo bout (src/arena/bout.js), its fight brains (src/arena/brain.js, tactics.js) and what hits do
   (src/arena/effects.js), all in Node – no browser:
   - a bout between his starter robot and Kubbur ends with a winner within the time cap, and the loser comes back to
     its corner whole and standing;
   - the same robots and seed give exactly the same bout (every pose, every hit, every line of the log), another seed
     another bout – also with claws grabbing;
   - over many seeds his robot is the favourite against Kubbur, and bouts are worth watching: mostly ring-outs, short,
     with hits;
   - every tactic is chosen and used in a real bout (its move in the log); each robot only tries what its build can do;
   - tools hit, and the hits are in the log; the claw grabs;
   - every effect fires and is undone: dizzy passes, a knocked-off part and a pulled plug come back when the robot is
     put back in its corner, the others pass by themselves in real bouts;
   - weird robots (the fuzz's) and a robot that can't move never break a bout, also against a claw;
   - tools matter: a claw robot beats the same robot without its claw most of the time. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import * as physics from '../../src/sim/world.js';
import { Quaternion, Vector3 } from 'three/webgpu';
import { buildRobot, disposeRobot } from '../../src/parts/build.js';
import { ROSTER, FIRST_FOE } from '../../src/arena/roster.js';
import { createBout, BOUT } from '../../src/arena/bout.js';
import { TACTICS } from '../../src/arena/tactics.js';
import { EFFECTS, W0 } from '../../src/arena/effects.js';
import { RING, TOP, edgeOf } from '../../src/arena/ring.js';
import { T } from '../../src/text/is.js';
import { randomRobot } from '../fuzz.mjs';
import { runBout, robotByName, describe, toolWorth } from '../fight.mjs';

const CAP = BOUT.count + BOUT.fight + 1;               // no bout runs past this many steps

/** A problem logger that keeps what it was told. */
function logger() {
  const seen = [];
  const report = (code, detail) => { seen.push(`${code} ${detail}`); };
  return { seen, report };
}

/** Two robots by name (tools/fight.mjs robotByName), built, with their brain styles and names. */
function pair(a, b, report = () => {}) {
  const A = robotByName(a), B = robotByName(b);
  return { builts: [buildRobot(A.data, report), buildRobot(B.data, report)], styles: [A.style, B.style], names: [a, b] };
}

test('a bout between his robot and Kubbur ends with a winner within the time cap; the loser bounces back whole', async () => {
  const { builts, styles } = pair('starter', FIRST_FOE), { result, steps, bout } = await runBout(builts, styles, 1);
  console.log(`  winner ${result?.winner} by ${result?.how} after ${((steps - BOUT.count) / 60).toFixed(1)} s`);
  assert.ok(result, 'it has a result');
  assert.ok([0, 1].includes(result.winner) && ['out', 'ko', 'points'].includes(result.how), `a winner and a way (${JSON.stringify(result)})`);
  assert.ok(steps <= CAP, `within the cap (${steps} steps)`);
  // the loser is put back in the ring (the scene does it after the cheer): standing on the canvas in the corner furthest
  // from the winner, still, and whole – nothing that happened to it in the bout is left
  const loser = 1 - result.winner, corner = bout.back(loser);
  for (let i = 0; i < 90; i++) bout.step();
  const s = bout.sights[loser], p = bout.bots[loser].main.translation(), w = bout.sights[result.winner], fx = bout.effects.state[loser];
  assert.ok(s.up > 0.95 && p.y > TOP - 0.2 && edgeOf(s.x, s.z) > 2, `back on its wheels in the ring (up ${s.up.toFixed(2)}, y ${p.y.toFixed(2)})`);
  assert.ok(Math.hypot(s.x - corner[0], s.z - corner[2]) < 2.5, 'in a corner');
  assert.ok(RING.all.every(c => Math.hypot(c.pos[0] - w.x, c.pos[2] - w.z) <= Math.hypot(corner[0] - w.x, corner[2] - w.z) + 1e-9), 'the one furthest from the winner');
  assert.ok(!fx.lost.length && !fx.unplugged.length && !fx.grabbed && !bout.bots[loser].debris.length, 'whole again');
  bout.dispose();
});

test('the same seed gives exactly the same bout, another seed another one – claws and all', async () => {
  const { builts, styles } = pair('krabbi', 'starter');
  const a = await runBout(builts, styles, 7), b = await runBout(builts, styles, 7), c = await runBout(builts, styles, 8);
  for (const r of [a, b, c]) r.bout.dispose();
  assert.deepEqual(b.result, a.result, 'the same result');
  assert.equal(b.hits, a.hits, 'the same hits');
  assert.equal(b.poses, a.poses, 'the same poses all the way through');
  assert.equal(JSON.stringify(b.bout.log), JSON.stringify(a.bout.log), 'the same log: every tactic, move, hit and effect at the same step');
  assert.ok(a.bout.log.some(e => e.kind === 'act' && e.what === 'close'), 'claws closed in it');
  assert.notEqual(c.poses, a.poses, 'another seed: another bout');
});

test('fair, with his robot the favourite against Kubbur: mostly ring-outs, short bouts, hits', async () => {
  const { builts, styles } = pair('starter', FIRST_FOE), n = 12, wins = [0, 0], how = { out: 0, ko: 0, points: 0 };
  let seconds = 0, hits = 0;
  for (let seed = 100; seed < 100 + n; seed++) {
    const r = await runBout(builts, styles, seed);
    r.bout.dispose();
    wins[r.result.winner]++; how[r.result.how]++;
    seconds += (r.result.tick - BOUT.count) / 60; hits += r.hits;
  }
  console.log(`  ${n} bouts: his robot won ${wins[0]}, Kubbur ${wins[1]}; ${JSON.stringify(how)}; ${(seconds / n).toFixed(1)} s and ${(hits / n).toFixed(1)} hits a bout`);
  assert.ok(wins[0] >= n * 0.5 && wins[0] <= n * 0.9, `his robot is the favourite (${wins[0]} of ${n})`);
  assert.ok(how.out >= n * 0.6, `mostly ring-outs (${how.out} of ${n})`);
  assert.ok(seconds / n < 20, `a bout lasts under 20 s on average (${(seconds / n).toFixed(1)} s)`);
  assert.ok(hits >= n, 'at least a hit a bout on average (sparks to see)');
});

// per tactic: robots whose bout shows it (the first one uses it), and the move it makes in the log (null: steering only)
const CASES = [
  ['centre', 'kubbur', 'flippi', null], ['push', 'kubbur', 'starter', null], ['flank', 'kubbur', 'starter', null],
  ['bait', 'spinnerBot', 'starter', 'sidestep'], ['guard', 'flippi', 'starter', null], ['grab', 'starter', 'kubbur', 'close'],
  ['flip', 'flippi', 'kubbur', 'flip'], ['spin', 'spinnerBot', 'kubbur', 'pass'], ['dash', 'boosterCar', 'kubbur', 'dash'],
];
const natural = [];                                    // every effect event of those bouts (for the effects test)

test('every tactic is chosen and used in a real bout; a robot only tries what its build can do', async () => {
  assert.deepEqual(CASES.map(c => c[0]).sort(), TACTICS.map(t => t.id).sort(), 'a case for every tactic');
  for (const [id, a, b, move] of CASES) {
    const { builts, styles, names } = pair(a, b);
    let found = null;
    for (let seed = 0; seed < 12 && !found; seed++) {
      const r = await runBout(builts, styles, seed);
      natural.push(...r.bout.log.filter(e => e.kind === 'fx'));
      const chosen = r.bout.log.findIndex(e => e.robot === 0 && e.kind === 'tactic' && e.id === id);
      const used = chosen >= 0 && (!move || r.bout.log.some((e, k) => k > chosen && e.robot === 0 && e.kind === 'act' && e.what === move));
      if (used) {
        const lines = r.bout.log.slice(chosen).filter(e => e.robot === 0 && e.kind !== 'reflex').slice(0, 4).map(e => describe(e, names).trim());
        found = { seed, tried: r.bout.tried, lines };
      }
      r.bout.dispose();
    }
    assert.ok(found, `${a} chooses and uses ${id} against ${b} in one of 12 bouts`);
    console.log(`  ${id.padEnd(6)} ${a} vs ${b}, seed ${found.seed}: ${found.lines.join(' · ')}`);
    assert.ok(found.tried[0].includes(id), `${id} is among what ${a} tries`);
  }
  const bout = await createBout({ physics, ...pair('starter', 'kubbur'), seed: 0 }), [his, kubbur] = bout.tried;
  bout.dispose();
  assert.ok(his.includes('grab') && !his.includes('flip') && !his.includes('dash'), `his starter robot can grab, not flip or dash (${his})`);
  assert.ok(!['grab', 'flip', 'spin', 'dash'].some(t => kubbur.includes(t)), `Kubbur has no tools: it pushes, flanks, baits (${kubbur})`);
});

test('tools hit and the hits are in the log; claws grab', async () => {
  const { builts, styles } = pair('krabbi', 'kubbur');
  for (let seed = 0; seed < 3; seed++) {
    const r = await runBout(builts, styles, seed), log = r.bout.log;
    const hits = log.filter(e => e.kind === 'tool' && e.robot === 0), grabs = log.filter(e => e.kind === 'fx' && e.fx === 'grabbed' && e.on && e.robot === 1);
    console.log(`  seed ${seed}: Krabbi's claw hit ${hits.length} times (hardest ${Math.max(0, ...hits.map(h => h.force))}), grabbed Kubbur ${grabs.length} times; ${r.result.winner ? 'Kubbur' : 'Krabbi'} won by ${r.result.how}`);
    assert.ok(hits.length > 0 && hits.every(h => h.tool === 'claw' && h.force > 0 && h.on > 0), 'claw hits, each with what it hit and how hard');
    assert.ok(!log.some(e => e.kind === 'tool' && e.robot === 1), 'Kubbur has no tool to hit with');
    r.bout.dispose();
  }
  assert.ok(natural.some(e => e.fx === 'grabbed' && e.on), 'grabs happen');
});

test('every effect fires and is undone: by itself, or when the robot is put back in its corner', async () => {
  const bout = await createBout({ physics, ...pair('starter', 'kubbur'), seed: 3 }), fx = bout.effects, kubbur = bout.bots[1];
  /** n steps of the bout. */
  const run = n => { for (let i = 0; i < n; i++) bout.step(); };
  /** True when effect `id` started (on) or ended (!on) for Kubbur in this bout so far (its log). */
  const told = (id, on) => bout.log.some(e => e.kind === 'fx' && e.robot === 1 && e.fx === id && e.on === on);
  run(BOUT.count + 10);
  const brain = 2, battery = 3, horn = 4;               // Kubbur's parts (src/arena/roster.js)
  // a spinner knocks its brain: dizzy for a moment
  fx.hit(1, brain, 'main', 4 * W0, 'spinner', () => null);
  assert.ok(fx.state[1].dizzy > 0, 'dizzy');
  run(EFFECTS.dizzy.ticks + 1);
  assert.ok(!fx.state[1].dizzy && told('dizzy', false), 'and over it by itself');
  // a hard knock on its horn: it rattles (the tell), then comes off and lies there
  fx.hit(1, horn, 'main', 6 * W0, 'spinner', () => null);
  assert.ok(told('loose', true) && !kubbur.debris.length, 'the horn rattles first');
  run(EFFECTS.loose.tell + 1);
  assert.ok(kubbur.debris.length === 1 && fx.state[1].lost.includes(horn), 'then it comes off as a piece of its own');
  // a knock right at its battery's plug pops the wire out: its wheels stop getting power
  const port = bout.sheets[1].ports.find(p => p.n === 1), body = kubbur.body(port.key), t = body.translation(), r = body.rotation();
  const at = port.at.clone().applyQuaternion(new Quaternion(r.x, r.y, r.z, r.w)).add(new Vector3(t.x, t.y, t.z));
  fx.hit(1, battery, 'main', 2 * W0, 'spinner', () => at);
  run(2);
  assert.ok(fx.state[1].unplugged.length === 1 && kubbur.gain(1) === 0, 'the plug is out: no power to its wheels');
  // put back in its corner: whole again – the horn on, the wire in, nothing left over
  bout.back(1);
  run(2);
  const s = fx.state[1], events = bout.log.filter(e => e.kind === 'fx');
  assert.ok(!s.lost.length && !s.unplugged.length && !s.dizzy && !kubbur.debris.length && kubbur.gain(1) > 0, 'whole again in its corner');
  bout.dispose();
  // the rest pass by themselves in real bouts (the bouts of the tactics test)
  const all = [...natural, ...events];
  for (const id of Object.keys(EFFECTS)) {
    assert.ok(all.some(e => e.fx === id && e.on), `${id} happens`);
    if (EFFECTS[id].undo === 'self') assert.ok(all.some(e => e.fx === id && !e.on), `${id} passes by itself`);
    assert.ok(T.fight.fx[id], `${id} has a name in src/text/is.js`);
  }
  for (const tactic of TACTICS) assert.ok(T.fight.tactics[tactic.id], `${tactic.id} has a name in src/text/is.js`);
  for (const id of Object.keys(ROSTER)) assert.ok(T.fight.foes[id], `${id} has a name in src/text/is.js`);
});

test('weird robots and a robot that cannot move never break a bout, also against a claw', async () => {
  const brainOnly = { id: 'lump', v: 1, name: '', parts: [{ n: 1, part: 'brain' }], wires: [] };
  const robots = [brainOnly, ...[3, 11, 27, 42, 58].map(k => randomRobot(`fight:${k}`).data)];
  for (const [i, data] of robots.entries()) {
    for (const foe of i % 2 ? [FIRST_FOE, 'krabbi'] : [FIRST_FOE]) {
      const log = logger(), builts = [buildRobot(data, log.report), buildRobot(ROSTER[foe].robot(), log.report)];
      const { result, steps, bout } = await runBout(builts, ['his', ROSTER[foe].style], i, log.report);
      const numbers = bout.sights.every(s => [s.x, s.z, s.heading, s.up].every(Number.isFinite));
      console.log(`  robot ${i} (${data.parts.length} parts) vs ${foe}: winner ${result?.winner} by ${result?.how} after ${((steps - BOUT.count) / 60).toFixed(1)} s, tries ${bout.tried[0].join(', ') || 'nothing'}${log.seen.length ? ' – ' + log.seen.join(', ') : ''}`);
      assert.ok(result && steps <= CAP, `robot ${i}: the bout ends (${steps} steps)`);
      assert.ok(numbers, `robot ${i}: no broken numbers`);
      assert.ok(!log.seen.some(s => s.startsWith('RA-F02')), `robot ${i}: nothing went wild`);
      if (data === brainOnly) assert.deepEqual([result.winner, result.how], [1, 'out'], 'a robot that cannot move is pushed out');
      bout.dispose();
      for (const b of builts) disposeRobot(b.group);
    }
  }
});

test('tools matter: a claw robot beats the same robot without its claw most of the time', async () => {
  for (const [name, part, least] of [['krabbi', 'claw', 6], ['starter', 'servo-disk', 5]]) {
    const t = await toolWorth(name, part, 10);
    console.log(`  ${name} with ${part} ${t.wins[0]} – ${t.wins[1]} without; ${JSON.stringify(t.moves)}`);
    assert.ok(t.wins[0] >= least, `${name} with its ${part} wins at least ${least} of 10 (${t.wins[0]})`);
  }
});
