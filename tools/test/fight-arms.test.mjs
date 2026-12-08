/* Unit tests for the arms and the show in a fight (the owner, 8 Dec: "both arms not used enough, it's either or – a few seconds
   both, then it forgets the other one; still not flips, bows"), all in Node – src/arena/brain.js, tactics.js, bout.js:
   - every arm works all fight long, in every tactic: with two arms (a claw and a plain arm, two claws, an arm and a flipper plate)
     no arm sits idle for 3 s or more in more than a few of the fight's 2-second windows, and the arms all travel;
   - his flipper robot tips the other robot over in most fights it plays against Kubbur;
   - a round's winner bows after its flourish. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import * as physics from '../../src/sim/world.js';
import { buildRobot } from '../../src/parts/build.js';
import { createFight } from '../../src/arena/fight-rounds.js';
import { SHOW } from '../../src/arena/brain.js';
import { robotByName } from '../fight.mjs';

const WINDOW = 120, IDLE = 0.3;           // 2 s of fight; an arm that moved less than this (radians) in it was idle

/**
 * Whole fights of `name` against `foe` (seeds 0 … seeds − 1). Returns { arms: per arm { windows, stuck (windows inside a stretch of
 * 3 s or more idle), travel (radians, all rounds) }, rounds, fights, tipped (fights in which its flipper tipped the other robot over),
 * bows (its bows after a round it won) }.
 * @param {string} name
 * @param {string} foe
 * @param {number} seeds
 */
async function play(name, foe, seeds) {
  const out = { arms: /** @type {{ windows: number, stuck: number, travel: number }[]} */ ([]), rounds: 0, fights: 0, tipped: 0, bows: 0 };
  for (let seed = 0; seed < seeds; seed++) {
    const a = robotByName(name), b = robotByName(foe);
    const fight = await createFight({ physics, builts: [buildRobot(a.data, () => {}), buildRobot(b.data, () => {})], styles: [a.style, b.style], seed: `arms:${seed}` });
    let tipped = false;
    while (!fight.over) {
      const bout = fight.bout, sight = bout.sights[0], n = sight.arms.length;
      const last = sight.arms.map(j => j.at), moved = sight.arms.map(() => 0), run = sight.arms.map(() => 0);
      let steps = 0;
      for (let k = 0; k < n; k++) out.arms[k] ??= { windows: 0, stuck: 0, travel: 0 };
      while (!bout.result) {
        fight.step();
        if (bout.phase !== 'fight') continue;
        sight.arms.forEach((j, k) => { out.arms[k].travel += Math.abs(j.at - last[k]); moved[k] += Math.abs(j.at - last[k]); last[k] = j.at; });
        if (++steps % WINDOW === 0) {
          sight.arms.forEach((_, k) => {
            out.arms[k].windows++;
            run[k] = moved[k] < IDLE ? run[k] + 1 : 0;
            if (run[k] >= 2) out.arms[k].stuck++;
            moved[k] = 0;
          });
        }
      }
      const end = bout.result.tick;
      while (bout.tick - end < SHOW.flourish + SHOW.bow + 5 && !fight.over) fight.step();      // (the round plays on: the cheer and the bow)
      for (const e of bout.log) {
        if (e.robot === 0 && e.kind === 'done' && e.id === 'flip' && e.ok) tipped = true;
        if (e.robot === 0 && e.kind === 'show' && e.what === 'bow' && bout.result.winner === 0 && !fight.over) out.bows++;
      }
      out.rounds++;
      if (!fight.over) await fight.next();
    }
    out.fights++;
    if (tipped) out.tipped++;
    fight.dispose();
  }
  return out;
}

test('every arm keeps working in every tactic: a claw and a plain arm, two claws, an arm and a flipper plate', async () => {
  for (const name of ['clawAndArm', 'twoClaws', 'flipArms']) {
    const r = await play(name, 'kubbur', 3);
    const plates = name === 'flipArms' ? 1 : 0;                       // (a flipper plate waits up like a shield between flips: not counted)
    const idle = r.arms.slice(plates).map(a => a.stuck / a.windows), travel = r.arms.slice(plates).map(a => a.travel / r.rounds);
    assert.ok(idle.every(x => x <= 0.3), `${name}: no arm idle for 3 s or more in over 30 % of the windows (${idle.map(x => x.toFixed(2))})`);
    assert.ok(Math.min(...travel) >= 0.2 * Math.max(...travel), `${name}: every arm travels (the claw's less: it holds still to grab) (${travel.map(x => x.toFixed(1))} radians a round)`);
  }
});

test('his flipper robot tips the other robot over in most fights, and a round\'s winner bows', async () => {
  const r = await play('flipArm', 'kubbur', 6);
  assert.ok(r.tipped >= r.fights * 0.5, `a flip that tipped Kubbur in ${r.tipped} of ${r.fights} fights`);
  assert.ok(r.bows >= 1, `it bowed after a round it won (${r.bows} times)`);
});
