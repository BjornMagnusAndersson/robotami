/* Unit tests for the fight's show (the owner, 7 Dec: "what happened to taunts, backing off, taking a bow and all that?
   … no trying to disconnect lines"), all in Node – src/arena/brain.js, tactics.js, bout.js, effects.js:
   - each robot's own flourish fits its personality and its build: no arm → a honk or a rock, no horn → a rock or a
     wiggle, nothing to do it with → nothing;
   - the face-off: in the countdown both robots swagger with their flourish, then square up – facing as they stood at the
     start, still near their corners;
   - a round's loser bows as the next round's countdown starts, before its face-off; the round's winner flourishes
     at once (the fight's winner dances instead);
   - taunts: a robot that has just won an exchange (shoved the other back, knocked something off it, the referee parted
     them) shows off a moment – only away from the edges, never long, the show-off more than the shy one;
   - backing off: a robot losing a shove backs off and charges again (a push) – with room, it rocks "come on!" first;
   - a push from afar now and then is a feint – straight at it, the swerve, then in from the side;
   - the cable hunt: robots eye a plug and go for it (one by a claw or a flipper is left alone); every hunt ends; a claw
     closing with a plug in its mouth pulls it out;
   - every show note the bouts can make has a picture (SHOWN) and a word that exists – no empty bubble, no bow by accident;
   - the same seed gives the same show, line for line. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import * as physics from '../../src/sim/world.js';
import { buildRobot } from '../../src/parts/build.js';
import { createBout, BOUT } from '../../src/arena/bout.js';
import { createFight } from '../../src/arena/fight-rounds.js';
import { SHOW, FACE, FLAIR, STYLES, LUCHA } from '../../src/arena/brain.js';
import { characterOf } from '../../src/parts/personality.js';
import { readdirSync, readFileSync } from 'node:fs';
import { SHOWN } from '../../src/arena/show.js';
import { T } from '../../src/text/is.js';
import { robotByName, runBout, humorTable } from '../fight.mjs';

/** Robots by name (tools/fight.mjs robotByName), built, with their brain styles. */
function pair(a, b) {
  const A = robotByName(a), B = robotByName(b);
  return { builts: [buildRobot(A.data, () => {}), buildRobot(B.data, () => {})], styles: [A.style, B.style] };
}

/** A robot that is only a brain: no wheels, no horn, no arm – nothing to show off with. */
// bouts of the back-off test: measured over 500 bouts (node tools/fight.mjs --humor=200), losing a shove and backing off comes about once
// in 11 bouts and the "come on!" rock once in 16, so 72 bouts expect about 6.6 and 4.5 of them – the least the test asks (2 and 1) is
// about 2 standard errors under that (24 bouts missed it now and then)
const BACKS = 72;
const LUMP = { id: 'lump', v: 1, name: '', parts: [{ n: 1, part: 'brain' }], wires: [] };

/** The show notes of a log (kind 'show'), as "robot what". */
const shows = log => log.filter(e => e.kind === 'show').map(e => `${e.robot} ${e.what}`);

test('every robot shows off in its own way: its personality\'s flourish, the first its build can do', async () => {
  const flourish = async (a, b = 'kubbur') => {
    const bout = await createBout({ physics, ...pair(a, b), seed: 1 });
    const move = bout.log.length, kinds = await (async () => { while (bout.tick < BOUT.count) bout.step(); return bout.log.slice(move); })();
    bout.dispose();
    return kinds.filter(e => e.kind === 'show' && e.what === 'faceoff').map(e => `${e.robot}:${e.move}`);
  };
  // his starter is Kátur (a bouncy rock), Kubbur Montinn (honk-honk: it has a horn), Flippi Feiminn (a shy wiggle),
  // Krabbi Syfjaður (it would stretch an arm – it has none that lifts: a wiggle)
  assert.equal(characterOf(robotByName('starter').data), 'cheerful');
  assert.deepEqual(await flourish('starter'), ['0:rock', '1:honk']);
  assert.deepEqual(await flourish('flippi', 'krabbi'), ['0:peek', '1:peek']);
  // weird robots: Montinn with no horn flexes its arm (strongArm is shy: it wiggles), a lump with nothing does nothing
  const showoff = name => { const r = robotByName(name); return { ...r.data, personality: 'showoff' }; };
  const bout = await createBout({ physics, builts: [buildRobot(showoff('starter'), () => {}), buildRobot(LUMP, () => {})], seed: 2 });
  while (bout.tick < BOUT.count) bout.step();
  assert.deepEqual(shows(bout.log), ['0 faceoff'], 'a show-off with an arm and no horn swaggers; a lump does nothing');
  assert.equal(bout.log.find(e => e.what === 'faceoff').move, 'flex');
  bout.dispose();
  for (const list of Object.values(FLAIR)) assert.ok(list.length > 0 && list.every(f => ['honk', 'flex', 'spin', 'rock', 'peek'].includes(f)));
});

test('the face-off: both swagger in the countdown, then square up – at the start facing as they stood, still in their corners', async () => {
  for (const [a, b] of [['starter', 'kubbur'], ['starter', 'flippi'], ['krabbi', 'kubbur']]) {
    for (let seed = 0; seed < 3; seed++) {
      const bout = await createBout({ physics, ...pair(a, b), seed });
      const start = bout.sights.map(s => ({ x: s.x, z: s.z, heading: s.heading }));
      let moved = [0, 0];
      while (bout.tick < BOUT.count) {
        bout.step();
        bout.sights.forEach((s, i) => { moved[i] = Math.max(moved[i], Math.hypot(s.x - start[i].x, s.z - start[i].z)); });
      }
      const faceoffs = bout.log.filter(e => e.kind === 'show' && e.what === 'faceoff');
      assert.equal(faceoffs.length, 2, `${a} v ${b} ${seed}: both swagger`);
      assert.ok(faceoffs.every(e => e.tick === -FACE.from), 'as the countdown nears its end');
      bout.sights.forEach((s, i) => {
        const face = Math.cos(s.heading - start[i].heading);
        assert.ok(face > 0.95, `${a} v ${b} ${seed}: robot ${i} faces as it stood (cos ${face.toFixed(3)}): the bout starts as it would have`);
        assert.ok(moved[i] < 1.5, `${a} v ${b} ${seed}: robot ${i} stays near its corner (${moved[i].toFixed(2)} units)`);
      });
      bout.dispose();
    }
  }
});

test('a round\'s loser bows as the next countdown starts, before its face-off; the round\'s winner flourishes at once', async () => {
  const { builts, styles } = pair('starter', 'kubbur');
  const fight = await createFight({ physics, builts, styles, seed: 3 });
  while (!fight.bout.result) fight.step();
  const { winner, tick } = fight.bout.result;
  while (fight.bout.tick - tick < SHOW.flourish + 30) fight.step();
  const cheer = fight.bout.log.find(e => e.kind === 'show' && e.what === 'cheer');
  assert.ok(cheer && cheer.robot === winner && cheer.move, 'the winner cheers with its flourish');
  assert.ok(!fight.bout.log.some(e => e.kind === 'beep'), 'no victory dance: the fight goes on');
  await fight.next();
  while (fight.bout.tick < BOUT.count) fight.step();
  const loser = 1 - winner, log = fight.bout.log.filter(e => e.robot === loser && e.kind === 'show');
  assert.deepEqual(log.map(e => e.what), ['bow', 'fired', 'faceoff'], 'the loser of round 1 bows, then swaggers, fired up (lucha libre: the comeback)');
  assert.equal(log[0].tick, -BOUT.count, 'the bow starts the countdown');
  assert.ok(!fight.bout.log.some(e => e.robot === winner && e.what === 'bow'), 'the winner doesn\'t bow');
  fight.dispose();
});

test('taunts: after a won exchange a showy robot shows off a moment – away from the edges, never for long; Montinn more than Feiminn', async () => {
  const why = {}, by = { kubbur: 0, flippi: 0 };
  for (const foe of ['kubbur', 'flippi']) {
    const p = pair('starter', foe);
    for (let seed = 0; seed < 16; seed++) {
      const bout = await createBout({ physics, ...p, seed });
      const since = [-1, -1];
      while (!bout.result && bout.tick < BOUT.count + BOUT.fight + 1) {
        bout.step();
        for (const e of bout.events) {
          if (e.kind === 'show' && ['comeon', 'stare', 'angry'].includes(e.what)) since[e.robot] = -1;   // (the "come on!" rock, the stare-down and the angry look are shows of their own)
          if (e.kind !== 'show' || (e.what !== 'taunt' && e.what !== 'crowd')) continue;   // (a taunt, or playing to the crowd)
          why[e.why] = (why[e.why] ?? 0) + 1;
          if (e.robot === 1 && e.what === 'taunt') by[foe]++;              // (its taunts: playing to the crowd comes with what its build can knock over)
          assert.ok(bout.sights[e.robot].edge > SHOW.edge - 0.3, `seed ${seed}: it taunts away from the edge (${bout.sights[e.robot].edge.toFixed(2)})`);
          since[e.robot] = bout.tick;
        }
        bout.tactics.forEach((t, i) => {
          if (t === 'show' && since[i] >= 0) assert.ok(bout.tick - since[i] <= Math.max(SHOW.taunt, LUCHA.crowd.ticks) + 1, `seed ${seed}: a taunt is over in ${Math.max(SHOW.taunt, LUCHA.crowd.ticks)} steps`);
        });
      }
      bout.dispose();
    }
  }
  console.log(`  32 bouts – taunts by why: ${JSON.stringify(why)}; by the other robot: ${JSON.stringify(by)}`);
  assert.ok((why.shove ?? 0) + (why.knock ?? 0) + (why.parted ?? 0) >= 3, 'won exchanges are shown off');
  assert.ok(by.kubbur > by.flippi, 'Kubbur (Montinn) shows off more than Flippi (Feiminn)');
});

test('backing off to charge again: a robot losing a shove backs off and charges; with room, it rocks "come on!" first', async () => {
  const p = pair('starter', 'kubbur'), seen = { losing: 0, charged: 0, rocks: 0, rockThenPush: 0 };
  for (let seed = 0; seed < BACKS; seed++) {
    const { bout } = await runBout(p.builts, p.styles, seed);
    const end = bout.result.tick - BOUT.count;
    bout.log.forEach((e, k) => {
      const soon = bout.log.slice(k + 1).filter(x => x.robot === e.robot && x.tick - e.tick < 150);
      const charges = soon.some(x => x.kind === 'tactic' && x.id === 'push') || end - e.tick < 150;   // (or the round was over first)
      if (e.kind === 'break' && e.why === 'losing') { seen.losing++; if (charges) seen.charged++; }
      if (e.kind === 'show' && e.what === 'comeon') { seen.rocks++; if (charges) seen.rockThenPush++; }
    });
    bout.dispose();
  }
  console.log(`  ${BACKS} bouts: ${JSON.stringify(seen)}`);
  assert.ok(seen.losing >= 2, `robots losing a shove back off (${seen.losing})`);
  assert.ok(seen.charged >= seen.losing * 0.8, `and charge again (${seen.charged} of ${seen.losing})`);
  assert.ok(seen.rocks >= 1 && seen.rockThenPush === seen.rocks, `the "come on!" rock happens, and a charge follows it (${seen.rockThenPush} of ${seen.rocks})`);
});

test('a push from afar now and then is a feint: straight at it, the swerve ("Hehe!"), then in from the side', async () => {
  let feints = 0, swerves = 0;
  for (const [a, b] of [['starter', 'kubbur'], ['kubbur', 'flippi'], ['starter', 'flippi']]) {
    const p = pair(a, b);
    for (let seed = 0; seed < 8; seed++) {
      const { bout } = await runBout(p.builts, p.styles, seed);
      bout.log.forEach((e, k) => {
        if (e.kind !== 'show' || e.what !== 'feint') return;
        feints++;
        const mine = x => x.robot === e.robot && x.kind === 'tactic';
        assert.equal(bout.log.slice(0, k).reverse().find(mine)?.id, 'push', 'a feint starts as a push');
        const done = bout.log.slice(k).find(x => x.robot === e.robot && x.kind === 'done');
        if (done?.id === 'push' && done.ok && done.tick - e.tick < 60) swerves++;
      });
      bout.dispose();
    }
  }
  console.log(`  ${feints} feints in 24 bouts, ${swerves} of them swerved past it`);
  assert.ok(feints >= 3, `feints happen (${feints} in 24 bouts)`);
  assert.ok(swerves >= feints * 0.6, 'and most swerve past it (a reflex – the edge, a wriggle – may take over)');
});

test('the cable hunt: robots go for each other\'s plugs – eyed, gone for, and when one pops it was eyed; every hunt ends', async () => {
  const got = { hunts: 0, done: 0, pops: 0 }, bouts = [['starter', 'flippi'], ['flippi', 'starter']].flatMap(ab => Array.from({ length: 15 }, (_, seed) => [ab, seed]));
  for (const [[a, b], seed] of bouts) {
    const p = pair(a, b), { bout } = await runBout(p.builts, p.styles, seed);
    for (const [k, e] of bout.log.entries()) {
      if (e.kind === 'tactic' && e.id === 'hunt') got.hunts++;
      if (e.kind === 'done' && e.id === 'hunt') got.done++;
      if (e.kind !== 'show' || e.what !== 'pop') continue;
      got.pops++;
      const before = bout.log.slice(0, k).reverse();
      assert.ok(before.some(x => x.robot === e.robot && x.kind === 'show' && x.what === 'hunt'), 'it had its eyes on the plug');
      assert.ok(before.some(x => x.robot !== e.robot && x.kind === 'fx' && x.fx === 'unplug' && e.tick - x.tick < 30), 'the other robot\'s plug popped out just now');
    }
    bout.dispose();
  }
  console.log(`  his starter and Flippi, 30 bouts: ${JSON.stringify(got)}`);
  assert.ok(got.hunts >= 3, 'they go for the plugs');
  assert.ok(got.done >= got.hunts - 30, 'every hunt ends (or the bout does)');
});

test('a claw closing with the other robot\'s plug in its mouth pulls it out: his starter, keen on plugs, pulls one of Flippi\'s', async () => {
  STYLES.keen = { ...STYLES.his, like: { ...STYLES.his.like, hunt: 5 } };       // (his brain, going for plugs whenever it may)
  const p = pair('starter', 'flippi'), got = { pinches: 0, pulled: 0, pops: 0 };
  for (let seed = 0; seed < 30; seed++) {
    const { bout } = await runBout(p.builts, ['keen', p.styles[1]], seed);
    for (const e of bout.log) {
      if (e.robot === 0 && e.kind === 'act' && e.what === 'pinch') got.pinches++;
      if (e.robot === 1 && e.kind === 'fx' && e.fx === 'unplug' && e.how === 'pull') got.pulled++;
      if (e.robot === 0 && e.kind === 'show' && e.what === 'pop') got.pops++;
    }
    bout.dispose();
  }
  delete STYLES.keen;
  console.log(`  starter (keen) against Flippi, 30 bouts: ${JSON.stringify(got)}`);
  assert.ok(got.pinches >= 1, 'it pinches at a plug');
  assert.ok(got.pulled >= 1 && got.pops >= 1, 'and pulls it out');
});

test('every show note the bouts can make is shown: a case of SHOWN, a bubble with words, a name for the hunt tactic', () => {
  const dir = new URL('../../src/arena/', import.meta.url), found = new Set();
  for (const file of readdirSync(dir).filter(f => f.endsWith('.js'))) {
    for (const [, what] of readFileSync(new URL(file, dir), 'utf8').matchAll(/kind: 'show', what: '([a-z]+)'/g)) found.add(what);
  }
  assert.deepEqual([...found].sort(), Object.keys(SHOWN).sort(), 'the notes the code makes are exactly the ones the picture knows');
  for (const [what, shown] of Object.entries(SHOWN)) {
    if (shown.bubble) assert.ok(T.fight.bubbles[shown.bubble], `${what}: its bubble has words`);
    assert.ok(shown.bubble || shown.act || shown.glance, `${what} is shown somehow`);
  }
  assert.ok(T.fight.tactics.hunt);
});

test('the same seed gives the same show, line for line', async () => {
  const p = pair('starter', 'flippi');
  const runs = [];
  for (let k = 0; k < 2; k++) {
    const fight = await createFight({ physics, ...p, seed: 'show' });
    const lines = [];
    while (!fight.over) {
      while (!fight.bout.result) fight.step();
      for (let t = 0; t < 90; t++) fight.step();
      lines.push(...shows(fight.bout.log));
      if (!fight.over) await fight.next();
    }
    fight.dispose();
    runs.push(lines);
  }
  assert.ok(runs[0].length > 4, 'it has a show');
  assert.deepEqual(runs[0], runs[1]);
});

test('in whole fights the show is there: a face-off every round, two or more other moments a fight', async () => {
  const [row] = await humorTable('starter', ['kubbur'], 6);
  assert.equal(row.moments.faceoff, row.rounds * 2, 'both robots swagger before every round');
  assert.ok(row.others.reduce((s, x) => s + x, 0) / row.fights >= 2, `two or more other show moments a fight (${row.others})`);
});
