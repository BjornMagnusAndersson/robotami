/* Unit tests for the close-up on a robot playing to the crowd (src/scenes/closeup.js), in Node:
   - the rules: a close-up holds 1.6 s, once per robot per round, only when it may start, and ends at once when the round
     is decided or a robot nears the edge;
   - the camera's place: inside the ropes, with the other robot never between it and the show-off, and room to see;
   - whole fights with the close-up driven the way the ring does (every 'crowd' note of a bout, 60 steps a second): every
     close-up that was not cut short holds at least 1.2 s, no robot has two in a round, none starts or goes on while the
     round is decided or a robot is at the edge, and the fight – result, rounds, steps, places – is the same, line for line,
     as one stepped with no close-up at all. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import * as physics from '../../src/sim/world.js';
import { buildRobot } from '../../src/parts/build.js';
import { createFight } from '../../src/arena/fight-rounds.js';
import { HALF } from '../../src/arena/ring.js';
import { createCloseup, closeupSide, endangered, CLOSEUP } from '../../src/scenes/closeup.js';
import { robotByName } from '../fight.mjs';

test('a close-up holds 1.6 s, once per robot per round, and ends at once when something needs watching', () => {
  const c = createCloseup();
  assert.ok(CLOSEUP.hold >= 1.2, 'at least 1.2 s');
  assert.equal(c.start(0, false), false, 'nothing starts while something else holds the camera');
  assert.equal(c.playing, false);
  assert.equal(c.start(0, true), true);
  assert.equal(c.who, 0);
  assert.equal(c.start(1, true), false, 'one at a time');
  let t = 0;
  while (c.update(1 / 60, true)) t += 1 / 60;
  assert.ok(Math.abs(t - CLOSEUP.hold) < 0.05, `held ${t.toFixed(2)} s`);
  assert.equal(c.start(0, true), false, 'robot 0 has had its one this round');
  assert.equal(c.start(1, true), true, 'robot 1 has not');
  assert.equal(c.update(1 / 60, false), false, 'a robot near the edge: it ends at once');
  c.reset();
  assert.equal(c.start(0, true), true, 'a new round: robot 0 may again');
  c.stop();
  assert.equal(c.playing, false);
  assert.equal(endangered([{ edge: 5 }, { edge: 4 }], null), false);
  assert.equal(endangered([{ edge: 5 }, { edge: CLOSEUP.edge - 0.1 }], null), true, 'near the edge');
  assert.equal(endangered([{ edge: 5 }, { edge: 4 }], { winner: 0 }), true, 'the round is decided');
});

test('the camera stands inside the ropes with room to see, and the other robot is not in front of the show-off', () => {
  const k = HALF - CLOSEUP.wall;
  for (let x = -HALF + 4; x <= HALF - 4; x += 1.5) for (let z = -HALF + 4; z <= HALF - 4; z += 1.5) for (const [dx, dz] of [[5, 0], [-5, 1], [0, 7], [2, -8], [0, 0.5]]) {
    const ox = Math.max(-HALF + 1, Math.min(HALF - 1, x + dx)), oz = Math.max(-HALF + 1, Math.min(HALF - 1, z + dz));
    const { angle, want } = closeupSide(x, z, 3, ox, oz);
    const cx = Math.max(-k, Math.min(k, x + Math.sin(angle) * want)), cz = Math.max(-k, Math.min(k, z + Math.cos(angle) * want));
    const room = Math.hypot(cx - x, cz - z);
    assert.ok(room >= 2.2, `(${x}, ${z}): the camera is ${room.toFixed(1)} units away`);
    if (Math.hypot(ox - x, oz - z) > 1.5) {
      // the other robot is not within the sector of the camera's side (it would stand in front of the show-off)
      const to = Math.atan2(ox - x, oz - z), off = Math.abs(Math.atan2(Math.sin(angle - to), Math.cos(angle - to)));
      assert.ok(off >= 0.5, `(${x}, ${z}) with the other at (${ox}, ${oz}): ${off.toFixed(2)} rad off the line to it`);
    }
  }
});

test('whole fights with the close-up: held at least 1.2 s each, once a robot a round, never over a decision or the edge, the fight untouched', async () => {
  const mine = robotByName('starter');
  /** A whole fight (best of three); with `show` the close-up is driven by its crowd notes; returns the fight as text and what the close-ups did. */
  async function fight(foeName, seed, show) {
    const foe = robotByName(foeName);
    const f = await createFight({ physics, builts: [buildRobot(mine.data, () => {}), buildRobot(foe.data, () => {})], styles: [mine.style, foe.style], seed });
    const c = createCloseup(), seen = [], steps = [];
    let round = 1;
    while (!f.over) {
      const bout = f.bout;
      let on = null;
      while (!bout.result) {
        f.step();
        if (show) {
          const danger = endangered(bout.sights, bout.result);
          for (const e of bout.events) {
            if (e.kind !== 'show' || e.what !== 'crowd') continue;
            const may = bout.clinch <= 0 && !danger;
            if (c.start(e.robot, may)) {
              assert.ok(!danger, 'it never starts over a robot at the edge or a decided round');
              on = { robot: e.robot, round, t: 0, cut: false };
              seen.push(on);
            }
          }
          if (c.playing) {
            on.t += 1 / 60;
            if (!c.update(1 / 60, !endangered(bout.sights, bout.result))) on.cut = on.t < CLOSEUP.hold - 0.05;
          }
        }
      }
      if (show && c.playing) { on.cut = on.t < CLOSEUP.hold - 0.05; c.update(1, false); }   // (the round is decided: it ends at once)
      steps.push(bout.tick);
      if (show) c.reset();
      if (!f.over) { await f.next(); round++; }
    }
    const text = JSON.stringify({ result: f.result, rounds: f.rounds, steps, poses: f.bout.bots.map(b => [{ ...b.main.translation() }, { ...b.main.rotation() }]) });
    f.dispose();
    return { text, seen };
  }
  const long = [], cutShort = [];
  for (const foe of ['flippi', 'kubbur']) for (let seed = 0; seed < 12; seed++) {
    const plain = await fight(foe, seed, false), shown = await fight(foe, seed, true);
    assert.equal(shown.text, plain.text, `${foe} ${seed}: the same fight with and without the close-up`);
    const per = new Set();
    for (const s of shown.seen) {
      const key = `${s.round}:${s.robot}`;
      assert.ok(!per.has(key), `${foe} ${seed}: robot ${s.robot} has only one close-up in round ${s.round}`);
      per.add(key);
      if (!s.cut) assert.ok(s.t >= 1.2, `${foe} ${seed}: held ${s.t.toFixed(2)} s`);
      (s.cut ? cutShort : long).push(s);
    }
  }
  assert.ok(long.length >= 6, `close-ups were played and held in full (${long.length}; ${cutShort.length} cut short)`);
});
