/* Unit tests for clinches (two robots locked together, pushing, nothing happening – the owner's "very anticlimactic"),
   all in Node:
   - the trail (where a robot has been over the last steps) tells a robot that jiggles on the spot, forwards and back, from
     one that goes somewhere, and can be cleared;
   - in real bouts the brains break a stalemate off (a 'break' line in the log) with more than one move – circling or
     feinting (a robot with a tool may try it instead);
   - no clinch lasts longer than the brains' time plus the referee's: when the brains can't undo one (the robots wedged
     into each other) the referee parts them – both upright, further apart, nothing lost – and the bout goes on;
   - a trail that goes somewhere (a robot shoving the other on) is not a clinch. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import * as physics from '../../src/sim/world.js';
import { buildRobot } from '../../src/parts/build.js';
import { createBout, BOUT } from '../../src/arena/bout.js';
import { CLINCH, createTrail } from '../../src/arena/clinch.js';
import { robotByName, runBout } from '../fight.mjs';

/** The longest a clinch may last (steps): the window it takes to see one, the referee's wait, and a little slack. */
const MOST = CLINCH.window + BOUT.part.after + 15;

/** His robot and an opponent by name, built, with their styles. */
function pair(a, b) {
  const A = robotByName(a), B = robotByName(b);
  return { builts: [buildRobot(A.data, () => {}), buildRobot(B.data, () => {})], styles: [A.style, B.style] };
}

test('the trail tells a robot that jiggles on the spot from one that goes somewhere, and can start over', () => {
  const trail = createTrail(CLINCH.window);
  for (let i = 0; i < CLINCH.window - 1; i++) trail.add(0, 0);
  assert.equal(trail.spread(), Infinity, 'not watched long enough yet');
  for (let i = 0; i < 300; i++) trail.add(Math.sin(i / 5) * 0.6, 0);
  assert.ok(trail.spread() < CLINCH.spread, `jiggling 0.6 either way is a clinch (${trail.spread().toFixed(2)})`);
  for (let i = 0; i < CLINCH.window; i++) trail.add(i * 0.05, 0);       // 3 units in a second: shoving on
  assert.ok(trail.spread() > CLINCH.spread, `going somewhere is not (${trail.spread().toFixed(2)})`);
  trail.clear();
  assert.equal(trail.spread(), Infinity, 'cleared: it has to be watched again');
});

test('the brains break a clinch off, in more than one way, and the referee parts what they cannot undo; none lasts long', async () => {
  const moves = {}, parts = [];
  let clinches = 0;
  for (const [a, b] of [['starter', 'kubbur'], ['starter', 'krabbi'], ['flipperCar', 'kubbur'], ['boosterCar', 'kubbur']]) {
    const p = pair(a, b);
    for (let seed = 0; seed < 6; seed++) {
      const { bout, lock } = await runBout(p.builts, p.styles, seed);
      clinches += lock.locked > 0 ? 1 : 0;
      assert.ok(lock.longest <= MOST, `${a} v ${b} seed ${seed}: the longest clinch lasts ${(lock.longest / 60).toFixed(1)} s (at most ${(MOST / 60).toFixed(1)} s)`);
      for (const e of bout.log) {
        if (e.kind === 'break') moves[e.move] = (moves[e.move] ?? 0) + 1;
        if (e.kind === 'referee') parts.push(`${a} v ${b} ${seed}`);
      }
      bout.dispose();
    }
  }
  console.log(`  ${clinches} of 24 bouts had a clinch; the brains broke off by ${JSON.stringify(moves)}; the referee parted ${parts.length} (${parts.slice(0, 3).join(', ')} …)`);
  assert.ok(clinches >= 6, 'clinches do happen (this test means something)');
  assert.ok(moves.circle > 0 && moves.feint > 0, `circling and feinting are both used (${JSON.stringify(moves)})`);
  assert.ok(parts.length > 0, 'the referee had to part some');
});

test('the referee parts a clinch: both robots upright, further apart, standing still – and the bout goes on; the same seed does the same', async () => {
  const p = pair('starter', 'kubbur');
  let found = -1;
  for (let seed = 0; seed < 12 && found < 0; seed++) {
    const { bout } = await runBout(p.builts, p.styles, seed);
    if (bout.log.some(e => e.kind === 'referee')) found = seed;
    bout.dispose();
  }
  assert.ok(found >= 0, 'a bout in 12 had the referee part a clinch');
  const run = async () => {
    const bout = await createBout({ physics, builts: p.builts, styles: p.styles, seed: found });
    const sights = [];
    let partAt = -1;
    /** How far apart the two robots' main bodies are, and how upright robot i's is (1 straight up), as the physics has them now. */
    const apart = () => { const [p, q] = bout.bots.map(bot => bot.main.translation()); return Math.hypot(p.x - q.x, p.z - q.z); };
    const upright = i => { const r = bout.bots[i].main.rotation(); return 1 - 2 * (r.x * r.x + r.z * r.z); };
    while (!bout.result) {
      const before = apart();
      bout.step();
      if (partAt < 0 && bout.events.some(e => e.kind === 'referee')) {
        partAt = bout.tick;
        sights.push(apart() > before + 1, upright(0) > 0.9, upright(1) > 0.9, bout.clinch === 0);
      }
    }
    const log = JSON.stringify(bout.log);
    bout.dispose();
    return { sights, partAt, log, result: bout.result };
  };
  const one = await run(), two = await run();
  assert.deepEqual(one.sights, [true, true, true, true], 'further apart, both upright, the count starts over');
  assert.ok(one.result && one.result.tick > one.partAt, 'the bout goes on after the referee has parted them');
  assert.equal(one.log, two.log, 'the same seed parts them the same way, and the bout goes the same');
});
