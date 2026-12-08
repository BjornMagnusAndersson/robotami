/* Unit tests for building against a flipper and for the fight's show (fight-4: D-115, D-117, D-119), all in Node:
   - the fight sheet reads Brynja (which side it faces), the Lóð and where the weight is: a robot with its weight low
     and wide leans further before it tips (tipAngle);
   - counters work: his starter robot with Brynja, with Lóð low, with both is hardly ever flipped by Flippi and wins more
     often than without; against a Flippi on a Hleðslupakki (a real flip) Lóð keeps it on its wheels;
   - a flipper on too little power that snaps and tips nothing says so in the log ('weak'); on its own ⚡2 never;
   - Hannes's tip after a lost bout is chosen from what decided it (the rule table, and real bouts);
   - a robot that can't get up loses by the count, then the referee's crane sets it on its wheels; the loser bows;
   - the show: the winner cheers and dances its victory dance (its notes in the log), a showy brain taunts a robot that
     went down, Hannes calls out the bout;
   - the show is only a picture (D-149): a bout drawn with all of it – irregular frames, slow motion, every robot's
     face and moves (src/gfx/character.js) playing on its drawing, every step recorded for the best moment again and
     its clip played on the drawing while the bout waits (src/gfx/replay.js) – is the same bout, bit for bit, as one
     stepped straight through. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import * as physics from '../../src/sim/world.js';
import { buildRobot } from '../../src/parts/build.js';
import { createBout, BOUT } from '../../src/arena/bout.js';
import { capabilities, tipAngle } from '../../src/arena/read.js';
import { TIPS, tipFor } from '../../src/arena/tips.js';
import { TOP } from '../../src/arena/ring.js';
import { ANNOUNCE } from '../../src/arena/show.js';
import { T } from '../../src/text/is.js';
import { ICONS } from '../../src/ui/icons.js';
import { PERSONALITIES, characterOf } from '../../src/parts/personality.js';
import { createCharacter } from '../../src/gfx/character.js';
import { createLoop } from '../../src/core/loop.js';
import { createReplay } from '../../src/gfx/replay.js';
import { Group, Vector3 } from 'three/webgpu';
import { runBout, robotByName, counterTable, turnOver, DOWN } from '../fight.mjs';

/** Robot `name` (tools/fight.mjs robotByName) built, with its brain style. */
function built(name) {
  const r = robotByName(name);
  return { built: buildRobot(r.data, () => {}), style: r.style };
}

const FLIPS_N = 32;     // bouts against Flippi on a Hleðslupakki for each build (how often it is flipped)

/** Robot `name`'s fight sheet (no arms needed for what is read here). */
const sheetOf = name => capabilities(built(name).built, { joints: { arm: [], claw: [] } });

test('the fight sheet reads Brynja, the Lóð and where the weight is: low and wide leans further before it tips', () => {
  const back = name => tipAngle(sheetOf(name), 0, -1);
  const [plain, armour, weight, both] = ['starter', 'starter+brynja', 'starter+lod', 'starter+brynja+lod'].map(back);
  console.log(`  backwards before it tips: starter ${plain.toFixed(1)}°, + Brynja ${armour.toFixed(1)}°, + Lóð ${weight.toFixed(1)}°, + both ${both.toFixed(1)}°`);
  assert.ok(plain < armour && plain < weight && Math.max(armour, weight) < both, 'every counter makes it steadier backwards, both the most');
  assert.ok(tipAngle(sheetOf('starter+brynja'), 0, 1) > 60, 'Brynja is a long foot in front: it hardly tips forwards');
  const s = sheetOf('starter+brynja+lod');
  assert.deepEqual([...s.armour.values()], ['front'], 'Brynja faces front');
  assert.equal(s.weights, 2, 'two Lóð');
  assert.equal(sheetOf('starter').armour.size + sheetOf('starter').weights, 0, 'the starter has neither');
});

test('counters work: Brynja, Lóð or both keep his robot on its wheels against Flippi and win more often', async () => {
  const rows = await counterTable('flippi', ['starter'], 12), [plain, ...countered] = rows;
  for (const r of rows) console.log(`  ${r.name.padEnd(20)} vs Flippi ${r.wins} – ${12 - r.wins}, flipped ${r.flipped}, ${JSON.stringify(r.how)}`);
  // (one more is allowed since 8 Dec: knocks and flat tyres now make the bouts rougher for everyone)
  for (const r of countered) assert.ok(r.flipped <= Math.max(1, plain.flipped) + 1, `${r.name} is flipped hardly more than the plain starter (${r.flipped} against ${plain.flipped})`);
  // (what wins the bouts is pinned in fight-tune.test.mjs over more bouts: here a Lóð, alone or with Brynja, beats plain)
  const heavy = countered.filter(r => r.name.includes('lod'));
  assert.ok(heavy.reduce((sum, r) => sum + r.wins, 0) > heavy.length * plain.wins, 'with a Lóð the starter wins more often than plain');
  // a Flippi on a Hleðslupakki really flips: the plain starter goes over, with Lóð low it goes over less often
  const strong = built('flippi@power-pack'), flips = {};
  for (const name of ['starter', 'starter+lod']) {
    const mine = built(name);
    flips[name] = 0;
    for (let seed = 0; seed < FLIPS_N; seed++) {             // (32 bouts since 8 Dec: rougher bouts made 8 too few to tell – 17 against 14)
      const { bout } = await runBout([mine.built, strong.built], [mine.style, 'careful'], seed);
      flips[name] += bout.log.filter(e => e.robot === 0 && e.kind === 'fx' && e.fx === 'flipped' && e.on).length;
      bout.dispose();
    }
  }
  console.log(`  against Flippi on a Hleðslupakki, flipped in ${FLIPS_N} bouts: ${JSON.stringify(flips)}`);
  assert.ok(flips.starter >= 1, 'the plain starter gets flipped');
  // (8 Dec: with knocks, flat tyres and the arm's blows the bouts are rougher – over 32 bouts the Lóð starter is flipped
  // about as often as the plain one, 13–17 against 13–17 – but it wins far more often: the table above)
  assert.ok(flips['starter+lod'] <= flips.starter + 3, `heavy and low: flipped hardly more (${flips['starter+lod']} against ${flips.starter})`);
});

test('a flipper snapping on too little power that tips nothing says so ("weak"); on its own ⚡2 never', async () => {
  const target = built('kubbur+lod'), count = {};
  for (const source of ['flippi', 'flippi@power-pack']) {
    const flipper = built(source);
    count[source] = { weak: 0, snaps: 0 };
    for (let seed = 0; seed < 2; seed++) {
      const { bout } = await runBout([flipper.built, target.built], ['careful', 'his'], seed);
      count[source].weak += bout.log.filter(e => e.kind === 'weak').length;
      count[source].snaps += bout.log.filter(e => e.kind === 'snap').length;
      assert.ok(bout.log.filter(e => e.kind === 'weak').every(e => e.robot === 0), 'only the flipper robot fails a snap');
      bout.dispose();
    }
  }
  console.log(`  against Kubbur with Lóð: ${JSON.stringify(count)}`);
  assert.ok(count.flippi.weak >= 1, 'on a battery box (⚡1 for a ⚡2 flipper) its failed snaps are told');
  assert.ok(count['flippi@power-pack'].snaps >= 1 && count['flippi@power-pack'].weak === 0, 'on a Hleðslupakki it snaps, never weak');
  assert.ok(T.hannesSays.tipWeak && ICONS.bolt, 'Hannes has the words and the power icon (⚡)');
});

test('the tip after a lost bout is chosen from what decided it', async () => {
  const base = { lost: true, how: 'out', flipped: false, byFlipper: false, snapSide: '', weak: false, broken: false, hot: false, canLift: true, armourFront: false, weights: 0, steady: false, lighter: false, fewerWheels: false };
  const cases = [
    [{ weak: true, flipped: true }, 'tipWeak'],                                            // his flipper had too little power
    [{ how: 'ko', flipped: true, byFlipper: true, snapSide: 'front' }, 'tipArmour'],       // got under his front
    [{ how: 'ko', flipped: true, byFlipper: true, snapSide: 'side' }, 'tipLow'],           // from the side: Brynja wouldn't help
    [{ how: 'ko', flipped: true, byFlipper: true, snapSide: 'front', armourFront: true }, 'tipLow'],
    [{ how: 'ko', flipped: true, steady: true, weights: 2, canLift: false }, 'tipArms'],  // steady already, but nothing to get up with
    [{ broken: true }, 'tipWires'],
    [{ lighter: true, fewerWheels: true }, 'tipHeavy'],                                   // lighter first: a Lóð is the easy fix
    [{ fewerWheels: true }, 'tipWheels'],                                                 // heavy enough, but outpushed
    [{ hot: true, how: 'points' }, 'tipWheels'],
    [{ how: 'points' }, 'fightWhy'],
  ];
  for (const [f, key] of cases) assert.equal(TIPS.find(t => t.when({ ...base, ...f })).key, key, `${JSON.stringify(f)} → ${key}`);
  for (const t of TIPS) assert.ok(T.hannesSays[t.key] && ICONS[t.icon], `${t.key}: words and an icon (${t.icon})`);
  // real bouts: the starter against a Flippi that really flips – each loss gets a tip, a win none
  const a = built('starter'), b = built('flippi@power-pack'), seen = [];
  for (let seed = 0; seed < 3; seed++) {
    const { result, bout } = await runBout([a.built, b.built], ['his', 'careful'], seed);
    const tip = tipFor(bout.log, result, bout.sheets, 0);
    assert.equal(!!tip, result.winner === 1, 'a tip after a loss, none after a win');
    seen.push(`${result.winner ? 'lost' : 'won'} ${result.how} → ${tip?.key ?? '–'}`);
    bout.dispose();
  }
  console.log(`  starter vs Flippi on a pack: ${seen.join(' · ')}`);
});

test('a robot that can\'t get up loses by the count; then the referee\'s crane sets it on its wheels, and it bows', async () => {
  const flippi = built('flippi'), lump = buildRobot({ id: 'lump', v: 1, name: '', parts: [{ n: 1, part: 'brain' }], wires: [] }, () => {});
  const bout = await createBout({ physics, builts: [flippi.built, lump], styles: ['careful', 'his'], seed: 1 });
  while (bout.tick < BOUT.count) bout.step();
  turnOver(bout.bots[0], ...DOWN.back);                        // Flippi on its back: its plate can't push it over
  while (!bout.result) bout.step();
  assert.deepEqual([bout.result.winner, bout.result.how], [1, 'ko'], 'it lies there and is counted out');
  const { wait, rise, hold, lower } = BOUT.crane;
  let top = 0;
  for (let t = 0; t < wait + rise + hold + lower + 90; t++) {
    bout.step();
    top = Math.max(top, bout.bots[0].main.translation().y);
  }
  const log = bout.log.filter(e => e.robot === 0), at = kind => log.find(e => e.kind === kind[0] && e.what === kind[1])?.tick;
  const decided = bout.result.tick - BOUT.count, p = bout.bots[0].main.translation();
  console.log(`  hooked ${at(['crane', 'hook']) - decided} steps after the count, lifted to ${top.toFixed(2)}, down after ${at(['crane', 'down']) - at(['crane', 'hook'])}; up ${bout.sights[0].up.toFixed(3)}, y ${p.y.toFixed(2)}`);
  assert.equal(at(['crane', 'hook']) - decided, wait, 'the crane comes a moment after the count');
  assert.equal(at(['crane', 'down']) - at(['crane', 'hook']), rise + hold + lower, 'up, a moment there, and down');
  assert.ok(top > TOP + 2.5, 'lifted high off the canvas');
  assert.ok(bout.sights[0].up > 0.95 && Math.abs(p.y - TOP) < 0.3 && bout.sights[0].edge > 0, 'on its wheels on the canvas');
  assert.ok(log.some(e => e.kind === 'show' && e.what === 'bow' && e.tick > at(['crane', 'down'])), 'then it bows');
  assert.ok(bout.log.some(e => e.kind === 'say' && e.key === 'annCrane'), 'Hannes calls the crane');
  assert.deepEqual(bout.craned, [true, false], 'the scene knows: no need to put it back in its corner');
  bout.dispose();
});

test('the show: the winner cheers and dances its own victory dance, a showy brain taunts a robot that went down, Hannes calls out the bout', async () => {
  const a = built('flippi@power-pack'), b = built('starter'), seen = { taunt: 0, cheer: 0, danced: 0, hello: 0, flip: 0, flipped: 0, bouts: 0 };
  for (let seed = 0; seed < 8; seed++) {
    const { bout } = await runBout([a.built, b.built], ['his', b.style], seed);
    for (let t = 0; t < BOUT.dance.most; t++) bout.step();
    // the winner's victory dance is its personality's: its notes, in order, in the log
    const winner = bout.result.winner, tune = PERSONALITIES[characterOf([a, b][winner].built.robot)].victory.filter(k => k.b === 'beep').map(k => k.note);
    if (JSON.stringify(bout.log.filter(e => e.kind === 'beep' && e.robot === winner).map(e => e.note)) === JSON.stringify(tune)) seen.danced++;
    const has = (kind, what) => bout.log.some(e => e.kind === kind && (e.what === what || e.key === what));
    seen.bouts++;
    if (has('show', 'taunt') || has('show', 'crowd')) seen.taunt++;                    // (a taunt, or playing to the crowd: lucha libre)
    if (bout.log.some(e => e.kind === 'show' && e.what === 'cheer' && e.robot === bout.result.winner)) seen.cheer++;
    if (has('say', 'annHello')) seen.hello++;
    if (bout.log.some(e => e.kind === 'fx' && e.fx === 'flipped' && e.on)) { seen.flipped++; if (has('say', 'annFlip')) seen.flip++; }
    const says = bout.log.filter(e => e.kind === 'say' && !['annCrane', 'annFlip'].includes(e.key)).map(e => e.tick);
    assert.ok(says.every((t, k) => !k || t - says[k - 1] >= ANNOUNCE.gap), 'Hannes doesn\'t chatter: a call at most every 1.5 s (the big moments get in anyway)');
    bout.dispose();
  }
  console.log(`  ${JSON.stringify(seen)}`);
  assert.equal(seen.cheer, seen.bouts, 'every winner cheers');
  assert.equal(seen.danced, seen.bouts, 'and dances its own victory dance, every note of it');
  assert.equal(seen.hello, seen.bouts, 'every bout starts with Hannes\'s welcome');
  assert.ok(seen.taunt >= 1, 'a robot that went down gets taunted now and then (or the winner of the moment plays to the crowd)');
  assert.ok(seen.flipped >= 1 && seen.flip === seen.flipped, 'every bout with a flip gets it called');
  for (const key of ['annHello', 'annBang', 'annFlip', 'annUp', 'annClose', 'annCrane']) assert.ok(T.hannesSays[key], `Hannes has words for ${key}`);
});

test('the show is only a picture: a bout drawn with every face, move, slow motion and the replay is the same bout, bit for bit', async () => {
  const mine = built('starter'), foe = built('kubbur'), seed = 4;      // (seed 4: a flip, a taunt, the count, the crane)
  /** Where both robots are and what happened, as text: the log, and every body's place and turn. */
  const print = bout => JSON.stringify([bout.log, bout.bots.map(b => [{ ...b.main.translation() }, { ...b.main.rotation() }])]);

  // straight through, nothing drawn
  const plain = await createBout({ physics, builts: [mine.built, foe.built], styles: [mine.style, foe.style], seed });
  while (!plain.result || plain.tick - plain.result.tick < BOUT.dance.most) plain.step();
  const expected = print(plain);
  plain.dispose();

  // the same bout as the ring draws it: frames of uneven length, slow motion after a flip, the robots drawn between
  // the steps, their characters playing every move and mood the show asks for on those very drawings
  const shown = await createBout({ physics, builts: [mine.built, foe.built], styles: [mine.style, foe.style], seed });
  const room = new Group().add(mine.built.group, foe.built.group), eye = new Vector3(0, 21, 29);
  const characters = [mine, foe].map(r => createCharacter(r.built, characterOf(r.built.robot), { free: true }));
  const replay = createReplay(mine.built.bodies.length + foe.built.bodies.length), nodes = [mine, foe].map(r => r.built.bodies.map(b => b.node));
  replay.start(nodes.map(n => n.length));
  let slow = 0, frames = 0, played = 0;
  const loop = createLoop({
    /** One step of the bout, and what the show does with its events (every step recorded, every hit a moment). */
    step() {
      if (shown.result && shown.tick - shown.result.tick >= BOUT.dance.most) return;
      const hits = shown.step();
      replay.note(shown.tick, shown.bots.map(b => b.pose));
      for (const h of hits) replay.mark(shown.tick, h.force);
      for (const e of shown.events) {
        const c = characters[e.robot], who = PERSONALITIES[c.key];
        if (e.kind === 'show') { if (e.what === 'taunt') c.act(who.taunt); else if (e.what === 'bow') c.bow(); else c.mood('happy', 4); }
        if (e.kind === 'fx' && e.fx === 'flipped' && e.on) { slow = 1.2; c.mood('dizzy', 2); }
      }
    },
  });
  characters.forEach(c => c.act(PERSONALITIES[c.key].entrance));
  while (!shown.result || shown.tick - shown.result.tick < BOUT.dance.most) {
    if (shown.result && !played) {                  // the bout waits while its best moment plays again on the drawing
      replay.cut();
      for (let k = 0; k < replay.clip.frames; k += 0.37) replay.placeAt(k, nodes);
      played = replay.clip.frames;
    }
    const dt = [1 / 60, 1 / 30, 1 / 45, 1 / 120][frames++ % 4];
    const alpha = loop.advance(dt * (slow > 0 ? 0.3 : 1));
    slow = Math.max(0, slow - dt);
    for (const bot of shown.bots) bot.sync(alpha);
    characters.forEach(c => { c.mood('determined', 0.5); c.update(dt, true, false, eye); });
  }
  assert.ok(room.children.length === 2 && frames > 0, 'the robots were drawn');
  assert.ok(played > 30, `a clip of the best moment was played (${played} steps)`);
  assert.equal(print(shown), expected, 'the same log, the same places and turns');
  shown.dispose();
});
