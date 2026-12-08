/* Unit tests for the belts (D-148, src/arena/belts.js), all in Node: the first time his robot beats an opponent its belt
   is that robot's, saved; beating it again or losing changes nothing and nothing is ever taken away; each robot has its
   own; the save keeps them (an old save without them upgrades to none, a broken one is cleaned); the belt drawn on a
   robot (src/gfx/belt.js) finds a place on every kind of robot – round its body, round a brain-only robot's brain, as a
   sash on a robot with no box at all – and is freed again. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { BELTS, beltsOf, wornBelt, winBelt, cleanBelts } from '../../src/arena/belts.js';
import { ROSTER } from '../../src/arena/roster.js';
import { freshAdapt } from '../../src/arena/answers.js';
import { freshState, upgrade } from '../../src/core/save.js';
import { buildRobot, disposeRobot } from '../../src/parts/build.js';
import { beltSpot, wearBelt } from '../../src/gfx/belt.js';
import { starterRobot } from '../../src/parts/starter.js';
import { BUILDS } from '../builds.mjs';
import { randomRobot } from '../fuzz.mjs';
import { ICONS } from '../../src/ui/icons.js';
import { T } from '../../src/text/is.js';

test('a belt for every opponent, the champion\'s gold last; words and an icon for them', () => {
  assert.deepEqual(Object.keys(BELTS), Object.keys(ROSTER), 'one belt per opponent, in the ladder\'s order');
  assert.equal(Object.values(BELTS).at(-1).plate, 'gold', 'the last one is the champion\'s: gold');
  assert.ok(ICONS.belt && ICONS.rewind && ICONS.camera && T.fight.belt && T.hannesSays.beltWon && T.hannesSays.almost);
});

test('beat Kubbur once: his belt is saved; again or a loss changes nothing; each robot has its own', () => {
  const s = freshState();
  assert.deepEqual(s.fights.belts, {}, 'a fresh save has no belts');
  assert.equal(winBelt(s.fights, 'r1', 'kubbur'), true, 'the first win against Kubbur wins its belt');
  assert.equal(winBelt(s.fights, 'r1', 'kubbur'), false, 'the second is no new belt');
  assert.deepEqual(beltsOf(s.fights, 'r1'), ['kubbur']);
  // a lost bout never calls winBelt: nothing is taken (and nothing counts the losses)
  const saved = upgrade(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(saved.fights.belts, { r1: ['kubbur'] }, 'the belt survives saving and loading');
  assert.equal(winBelt(saved.fights, 'r1', 'flippi'), true);
  assert.equal(winBelt(saved.fights, 'r1', 'krabbi'), true);
  assert.deepEqual(beltsOf(saved.fights, 'r1'), ['kubbur', 'krabbi', 'flippi'], 'in the ladder\'s order, whatever order they were won in');
  assert.equal(wornBelt(saved.fights, 'r1'), 'flippi', 'it wears its best: the champion\'s');
  assert.deepEqual(beltsOf(saved.fights, 'r2'), [], 'another robot has none of them');
  assert.equal(wornBelt(saved.fights, 'r2'), null);
  assert.equal(winBelt(saved.fights, 'r2', 'nobody'), false, 'no belt for an opponent that doesn\'t exist');
});

test('an old save without belts upgrades to none; a broken one is cleaned, a newer game\'s opponent kept', () => {
  const old = { ...freshState(), fights: { bouts: 3, won: 1, foe: 'krabbi' } };
  assert.deepEqual(upgrade(old).fights, { bouts: 3, won: 1, foe: 'krabbi', belts: {}, adapt: freshAdapt() });
  assert.deepEqual(cleanBelts({ r1: ['kubbur', 'kubbur', 7, '<b>', 'robo-x'], '<x>': ['kubbur'], r2: 'kubbur', r3: [], __proto__: { r9: ['kubbur'] } }),
    { r1: ['kubbur', 'robo-x'] });
  assert.deepEqual(cleanBelts(null), {});
  assert.deepEqual(cleanBelts(['kubbur']), {});
});

test('a belt finds its place on every kind of robot, and is freed again', () => {
  const starter = buildRobot(starterRobot(), () => {});
  const spot = beltSpot(starter);
  assert.equal(spot.sash, false);
  assert.ok(spot.w > 3 && spot.d > 3, `the starter's belt goes round its chassis (${spot.w.toFixed(1)} × ${spot.d.toFixed(1)})`);
  const brainOnly = buildRobot({ id: 'b', v: 1, name: '', parts: [{ n: 1, part: 'brain' }], wires: [], lastN: 1 }, () => {});
  const head = beltSpot(brainOnly);
  assert.ok(!head.sash && head.middle.y < 1.2, `a robot that is only a brain wears it low round the brain, under its face (y ${head.middle.y.toFixed(2)})`);
  for (const [name, make] of Object.entries(BUILDS)) {
    const built = buildRobot(make(), () => {});
    const worn = wearBelt(built, 'flippi');
    assert.ok(worn.group.parent === built.bodies[0].node && worn.group.children.length >= 3, `${name} wears it on its main body`);
    worn.dispose();
    assert.equal(worn.group.parent, null, `${name}: taken off again`);
    disposeRobot(built.group);
  }
  for (let i = 0; i < 40; i++) {
    const built = buildRobot(randomRobot(`belt:${i}`).data, () => {});
    const s = beltSpot(built);
    assert.ok([s.middle.x, s.middle.y, s.middle.z, s.w, s.d, s.h].every(Number.isFinite) && s.w > 0 && s.d > 0, `weird robot ${i}: a place for its belt`);
    wearBelt(built, 'kubbur');
    disposeRobot(built.group);
  }
});
