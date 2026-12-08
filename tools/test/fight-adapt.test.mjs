/* Unit tests for the opponents that answer his build (fight-adapt: D-170), all in Node:
   - his robot is read for its strongest trick (armour, weight, both, four wheels, a flipper, a spinner, a booster, a claw);
   - the first bout against an opponent is its plain self; it answers what it saw him WIN with, from the next bout on, and
     a loss never teaches it anything; a trick with no answer meets the plain opponent again;
   - three lost bouts in a row against an opponent that came with something make Hannes point at a part – a changed robot,
     a win or a plain opponent starts the count again;
   - every answer is real parts that fit on the opponent, with its own words and icons, and the hint's picture is a part
     that beats it;
   - no build wins every time: the build he keeps using is held to no more than nine bouts in ten by the opponent that
     answers it, and the build each hint points at holds its own against its answer (the rates measured are in the test);
   - everything stays replayable (the same save gives the same opponent and the same bout) and old or broken saves load. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { buildRobot } from '../../src/parts/build.js';
import { capabilities } from '../../src/arena/read.js';
import { ROSTER } from '../../src/arena/roster.js';
import { ANSWERS, ADDS, HINT_AFTER, answerFor, boutOver, cleanAdapt, freshAdapt, trickOf, wantsHint, withAdds } from '../../src/arena/answers.js';
import { freshState, upgrade } from '../../src/core/save.js';
import { T } from '../../src/text/is.js';
import { ICONS } from '../../src/ui/icons.js';
import { robotByName, runBout, table, answeredName, SPIN_MOUNTS } from '../fight.mjs';

/** The build of his that each hint's picture stands for: a part that does well against what the opponent brought. */
const HINT_BUILD = { weight: 'starter+lod', armour: 'starter+brynja', wheel: 'starter+wheels', bolt: 'strongArm' };
/** The build of his that keeps being used for each answered trick. */
const KEPT = { armour: 'starter+brynja', weight: 'starter+lod', both: 'starter+brynja+lod', wheels: 'starter+wheels', claw: 'starter', flipper: 'flipArm' };
// Bouts per pair, set from the rates measured over 144 bouts each (SE = sqrt(p (1 − p) / n)), so that each bar is two or more
// standard errors from the measured rate (with 16 bouts the bars were under one, and a change to any bout flipped a pair):
// the build he keeps using wins 41–76 % against its answer (the most: four wheels against Kubbur's Brynja, 76 %), so no
// more than 90 % in 48 bouts; the build the hint points at wins 47–99 % (the least: a Lóð against Flippi on a Hleðslupakki,
// 47 %), so at least 30 % in 36 bouts.
const STAY_N = 48, STAY_MAX = 0.9;
const HINT_N = 36, HINT_MIN = 0.3;

test('his robot is read for its strongest trick', () => {
  const trick = name => trickOf(robotByName(name).data);
  assert.equal(trick('starter'), 'claw', 'his starter robot: its claw');
  assert.equal(trick('starter+brynja'), 'armour');
  assert.equal(trick('starter+lod'), 'weight');
  assert.equal(trick('starter+brynja+lod'), 'both');
  assert.equal(trick('starter+wheels'), 'wheels');
  assert.equal(trick('starter+wheels+brynja'), 'armour', 'armour is the strongest trick, four wheels or not');
  assert.equal(trick('flipperCar'), 'flipper');
  assert.equal(trickOf(SPIN_MOUNTS['car3 front']()), 'spinner');
  assert.equal(trick('spinnerBot'), 'wheels', 'a spinner on four wheels: the four wheels come first');
  assert.equal(trick('boosterCar'), 'booster');
  assert.equal(trick('strongArm'), 'claw');
  assert.equal(trick('starter~claw'), 'plain', 'the starter without its claw has no trick');
});

test('the first bout is the plain opponent; it answers what it saw him win with, from the next bout on, and a loss teaches it nothing', () => {
  const adapt = freshAdapt(), armour = robotByName('starter+brynja').data, plain = robotByName('starter~claw').data;
  for (const foe of Object.keys(ROSTER)) assert.deepEqual(answerFor(adapt, foe).adds, [], `${foe}: plain at the first bout`);
  boutOver(adapt, 'kubbur', armour, false, false);
  assert.deepEqual(answerFor(adapt, 'kubbur').adds, [], 'he lost with armour: nothing to answer');
  boutOver(adapt, 'kubbur', armour, true, false);
  assert.deepEqual(answerFor(adapt, 'kubbur').adds, ANSWERS.kubbur.armour.adds, 'he won with armour: Kubbur comes with an answer');
  assert.deepEqual(answerFor(adapt, 'flippi').adds, [], 'an opponent that has not seen him win is still plain');
  boutOver(adapt, 'kubbur', armour, false, true);
  assert.deepEqual(answerFor(adapt, 'kubbur').adds, ANSWERS.kubbur.armour.adds, 'losing to the answer does not make it forget');
  boutOver(adapt, 'kubbur', plain, true, true);
  assert.deepEqual(answerFor(adapt, 'kubbur').adds, [], 'he won with something with no trick: Kubbur is plain again');
});

test('three lost bouts in a row against an opponent that came with something: Hannes points at a part; a change ends the count', () => {
  const adapt = freshAdapt(), robot = robotByName('starter+brynja').data;
  boutOver(adapt, 'kubbur', robot, true, false);
  for (let lost = 1; lost <= HINT_AFTER; lost++) {
    boutOver(adapt, 'kubbur', robot, false, true);
    assert.equal(wantsHint(adapt, 'kubbur', robot), lost >= HINT_AFTER, `after ${lost} lost`);
  }
  assert.ok(answerFor(adapt, 'kubbur').hint in ICONS, 'the hint is a picture Hannes has');
  assert.ok(!wantsHint(adapt, 'kubbur', robotByName('starter+brynja+lod').data), 'a different robot: no hint');
  boutOver(adapt, 'kubbur', robot, false, true);
  boutOver(adapt, 'kubbur', robot, true, true);
  assert.ok(!wantsHint(adapt, 'kubbur', robot), 'a win ends the count');
  for (let i = 0; i < 2; i++) boutOver(adapt, 'kubbur', robot, false, true);
  boutOver(adapt, 'kubbur', robot, false, false);
  boutOver(adapt, 'kubbur', robot, false, true);
  assert.ok(!wantsHint(adapt, 'kubbur', robot), 'a lost bout against a plain opponent ends the count');
});

test('every answer is real parts that fit the opponent, with words and a picture; the hint is a part that beats it', () => {
  for (const [foe, tricks] of Object.entries(ANSWERS)) {
    assert.ok(ROSTER[foe], `${foe} is an opponent`);
    for (const [trick, { adds, hint }] of Object.entries(tricks)) {
      const id = `${foe} against ${trick}`, plain = ROSTER[foe].robot(), dressed = withAdds(plain, adds, ROSTER[foe].accent);
      assert.ok(adds.length && adds.every(a => ADDS[a]), `${id}: known parts`);
      const problems = [], built = buildRobot(dressed, (...a) => problems.push(a.join(' ')));
      assert.deepEqual(problems, [], `${id}: builds with nothing wrong`);
      const added = adds.reduce((sum, a) => sum + (ADDS[a].parts?.length ?? 0), 0);
      assert.equal(built.parts.length, plain.parts.length + added, `${id}: every part found its socket`);
      assert.ok(ICONS[ADDS[adds[0]].icon] && ICONS[hint], `${id}: icons`);
      assert.ok(T.fight.brought[adds[0]]?.includes('{foe}'), `${id}: Hannes has words for it`);
      assert.ok(HINT_BUILD[hint], `${id}: the hint's picture stands for a build`);
      assert.notEqual(trickOf(dressed), 'plain', 'the answers are the tricks he can build too');
    }
  }
  const sheet = name => capabilities(buildRobot(robotByName(name).data, () => {}), { joints: { arm: [], claw: [] } });
  assert.equal(sheet('kubbur+lod').weights, 2, 'Kubbur with a Lóð on each side');
  assert.deepEqual([...sheet('kubbur+brynja').armour.values()], ['front'], 'Kubbur with a Brynja on its front');
  assert.equal(sheet('flippi+pack').mass > sheet('flippi').mass, true, 'a Hleðslupakki is heavier than a battery box');
});

test('no build wins every time: the one he keeps using is held to no more than nine bouts in ten, and the hint points at a build that holds its own against each answer', async () => {
  const stay = [], beat = new Map();
  for (const [foe, tricks] of Object.entries(ANSWERS)) {
    for (const [trick, { hint }] of Object.entries(tricks)) {
      const bot = answeredName(foe, trick);
      if (KEPT[trick]) stay.push([KEPT[trick], bot]);
      beat.set(bot, HINT_BUILD[hint]);
    }
  }
  const wins = async (build, bot, n) => (await table([build], [bot], n)).at(0).cells[0].wins;
  for (const [build, bot] of stay) {
    const w = await wins(build, bot, STAY_N);
    console.log(`  ${build.padEnd(19)} against ${bot.padEnd(20)} ${w} – ${STAY_N - w}`);
    assert.ok(w <= STAY_N * STAY_MAX, `${build} against ${bot}: no more than ${STAY_MAX * 100} % (${w} of ${STAY_N})`);
  }
  for (const [bot, build] of beat) {
    const w = await wins(build, bot, HINT_N);
    console.log(`  ${build.padEnd(19)} against ${bot.padEnd(20)} ${w} – ${HINT_N - w}  (what its hint points at)`);
    assert.ok(w >= HINT_N * HINT_MIN, `${bot} has an answer: ${build} wins at least ${HINT_MIN * 100} % (${w} of ${HINT_N})`);
  }
});

test('the same save gives the same opponent and the same bout; the opponent comes back from a save', async () => {
  const adapt = freshAdapt();
  boutOver(adapt, 'kubbur', robotByName('starter+lod').data, true, false);
  const bot = () => withAdds(ROSTER.kubbur.robot(), answerFor(adapt, 'kubbur').adds, ROSTER.kubbur.accent), me = robotByName('starter+brynja');
  const run = () => runBout([buildRobot(me.data, () => {}), buildRobot(bot(), () => {})], [me.style, ROSTER.kubbur.style], 4);
  const [first, again] = [await run(), await run()];
  for (const r of [first, again]) r.bout.dispose();
  assert.equal(again.poses, first.poses, 'the same poses all the way through');
  assert.equal(JSON.stringify(again.bout.log), JSON.stringify(first.bout.log), 'the same log');
  const saved = JSON.parse(JSON.stringify({ ...freshState(), fights: { bouts: 5, won: 2, foe: 'kubbur', adapt } }));
  assert.deepEqual(upgrade(saved).fights.adapt, adapt, 'what the opponents have seen is kept');
});

test('old and broken saves load: nothing seen, ids that are no ids dropped, the count kept sensible', () => {
  assert.deepEqual(freshState().fights.adapt, freshAdapt(), 'a new save has seen nothing');
  assert.deepEqual(upgrade({ ...freshState(), fights: { bouts: 3, won: 1, foe: 'flippi' } }).fights.adapt, freshAdapt(), 'an older save has seen nothing');
  const odd = cleanAdapt({ seen: { kubbur: 'armour', '<b>': 'weight', krabbi: 7, flippi: '<i>', __proto__x: 'claw' }, row: { foe: 'kubbur', sig: 'brain,claw', lost: -4 } });
  assert.deepEqual(odd.seen, { kubbur: 'armour' }, 'only ids that look like ids');
  assert.deepEqual(odd.row, { foe: 'kubbur', sig: 'brain,claw', lost: 0 }, 'a negative count is none');
  for (const junk of [null, 5, 'x', [], { seen: [], row: 3 }, { seen: { a: 'b' }, row: { foe: 1, sig: 2, lost: 'x' } }]) {
    assert.doesNotThrow(() => cleanAdapt(junk), `junk ${JSON.stringify(junk)} is no trouble`);
  }
});
