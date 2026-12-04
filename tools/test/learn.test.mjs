/* The learning watcher (src/core/learn.js): scripted play through real robot edits (src/workshop/edit.js) and real
   robot facts (src/workshop/facts.js), checked against what the report may claim:
   - tipped → a caster under its nose (wider) → it stands: fixed; then undo → taken back, the problem is open again;
   - a red robot taken to the hall has met its balance; tipping off a ramp with a green robot is met only, once a day;
   - the fuse → a power pack → a good drive: confirmed; a drive that sags again confirms nothing;
   - no power → wired the next day: fixed on a later day (came back), with the hint when the line was on screen;
   - a new servo wired before its first drive, on a later day than wires were met, no wire line shown: known;
   - too heavy → "lifted something lighter" (no change) stays open; a short arm in place of the long one fixes it;
   - hints, his own way, asking for help, stages only forward, new parts, loops, goals, a snap after misses, expiry;
   - random play (edits, undos, drives, Hannes's lines in any order): every claim has a change behind it that fixes
     the problem in the robot's facts, none comes from undo. Run: npm test */
import { test } from 'node:test';
import { T } from '../../src/text/is.js';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { starterRobot } from '../../src/parts/starter.js';
import { buildRobot } from '../../src/parts/build.js';
import { robotFacts } from '../../src/workshop/facts.js';
import { addPart, addWire, removePart, removeWire, turnPart, freeSockets } from '../../src/workshop/edit.js';
import { createLearner, freshMind, freshLine, dayOf, IDEAS, LEARN } from '../../src/core/learn.js';
import { createRng } from '../../src/core/rng.js';
import { POWER_BUILDS, BUILDS } from '../builds.mjs';
import { ROBOTS, powerDrive } from './robots.mjs';
import { createDiary } from '../../src/core/diary.js';

/** The facts of a saved robot. */
const F = data => robotFacts(buildRobot(data, () => {}));

/**
 * A little play session: a watcher with its mind and day lines, his robot as he edits it (with undo), the clock.
 * Returns the watcher's events as plain verbs, and today's entries.
 */
function session(start = '2027-01-18T14:00:00') {
  let clock = new Date(start), robot = null, past = [];
  const lines = new Map(), mind = freshMind();
  /** Today's line (made the first time it is asked for). */
  const line = () => { const d = dayOf(clock); if (!lines.has(d)) lines.set(d, freshLine(d)); return lines.get(d); };
  const learn = createLearner({ mind, line, now: () => clock });
  return {
    learn, mind, lines, line,
    get robot() { return robot; },
    /** Put a robot on the pad. */
    show(data) { robot = data; past = []; learn.robot(data.id, F(data), 'show'); },
    /** His edit (the robot after it). */
    change(next) { past.push(robot); robot = next; learn.robot(next.id, F(next), 'change'); },
    /** Undo the last edit. */
    undo() { robot = past.pop(); learn.robot(robot.id, F(robot), 'undo'); },
    /** Hannes says a line (shown: he is awake, it is on screen). */
    say(key, shown = true) { learn.said(key); if (shown) learn.shown(key); },
    /** A drive in the hall: the lines said during it, then leaving after `seconds` with `lift` seconds of lifting. */
    drive(seconds = 30, lift = 2, lines = []) {
      learn.hall();
      for (const key of lines) this.say(key);
      learn.drive(robot.id, { seconds, lift });
    },
    /** Let `minutes` pass. */
    wait(minutes) { clock = new Date(clock.getTime() + minutes * 60000); },
    /** The entries of today's line (or of `day`). */
    ep(day = dayOf(clock)) { return lines.get(day)?.ep ?? []; },
  };
}

/**
 * For the random play: is the robot with facts b better at the idea than it was with facts a (when he met the
 * problem), worked out here on its own – the verdict brighter, less asked of the sources, a part without power
 * wired, an arm that lifted then has a lighter task now (its load over its servo's strength – the same servo, or a
 * stronger one in its place), a source that lasts longer, fewer parts on too strong power.
 */
const BETTER = {
  balance: (a, b) => ['red', 'amber', 'green'].indexOf(b.verdict) > ['red', 'amber', 'green'].indexOf(a.verdict),
  powerShare: (a, b) => Math.max(...b.sources.map(x => x.need / x.cap)) < Math.max(...a.sources.map(x => x.need / x.cap)),
  wire: (a, b) => a.unpowered.some(n => b.users.includes(n) && !b.unpowered.includes(n)),
  armLoad: (a, b) => a.arms.some(x => x.lifts && b.arms.some(y => y.lifts && (y.n === x.n || (y.at === x.at && y.strength > x.strength))
    && y.load / y.strength < x.load / x.strength)),
  energy: (a, b) => Math.max(...b.sources.map(x => x.energy)) > Math.max(...a.sources.map(x => x.energy)),
  powerLevel: (a, b) => b.hot.length < a.hot.length,
};

/** The claims (outcomes that say he figured something out) among entries. */
const claims = ep => ep.filter(e => ['fixed', 'confirmed', 'known'].includes(e[1]) && e[0] !== 'snap');

test('tipped → a caster under its nose makes it wider → it stands: fixed (without a hint); undo takes it back', () => {
  const s = session();
  s.show(ROBOTS.noCaster());
  assert.equal(F(s.robot).verdict, 'red');
  s.drive(5, 0, ['tipped']);
  assert.deepEqual(s.ep(), [['balance', 'met', '', 0, '', '', 'red']], 'a red robot in the hall: met (tipping there again adds nothing)');
  s.change(addPart(s.robot, { part: 'mover-caster', on: [1, 'bottom-front'] }).robot);
  assert.notEqual(F(s.robot).verdict, 'red');
  assert.deepEqual(s.ep(), [['balance', 'fixed', 'wider', 0, '', '', 'red']], 'fixed by making it wider, at the first try');
  assert.deepEqual(s.mind.ideas.balance, ['2027-01-18', '2027-01-18', ''], 'met and solved today; not known (the same day)');
  s.undo();
  assert.equal(s.ep()[0][1], 'undone', 'undo brings the problem back: the fix is taken back');
  assert.deepEqual(s.mind.ideas.balance, ['2027-01-18', '', ''], '…and so is the stage it gave');
  assert.equal(s.mind.open.length, 1, 'the problem is open again');
  s.change(addPart(s.robot, { part: 'mover-caster', on: [1, 'bottom-front'] }).robot);
  s.drive(25, 2);
  assert.deepEqual(s.ep(), [['balance', 'confirmed', 'wider', 1, '', '', 'red']], 'fixed again for real (the undone try counts), and a good drive confirms it');
  s.undo();
  assert.equal(s.ep()[0][1], 'confirmed', 'after the drive an undo is just a new change: the fix stands');
});

test('a problem gone by undo is undone, never fixed; tipping with a green robot is met only, once a day', () => {
  const s = session();
  s.show(BUILDS.plateCar());
  s.change(removePart(s.robot, 4).robot);                // he takes the caster off: red
  s.drive(3, 0, ['tipped']);
  s.undo();
  assert.deepEqual(s.ep().map(e => e[1]), ['undone']);
  assert.deepEqual(s.mind.ideas.balance, ['2027-01-18', '', '']);
  s.drive(30, 2, ['tipped', 'tipped']);                   // green: it tipped off something
  assert.deepEqual(s.ep().map(e => e[1]), ['undone'], 'met already today: nothing more');
  assert.equal(s.mind.open.length, 0);
});

test('the fuse → a power pack in place of the battery box → a good drive: confirmed; a drive that sags again confirms nothing', () => {
  const s = session(), pack = r => ({ ...r, parts: r.parts.map(p => (p.part === 'power-aa' ? { ...p, part: 'power-pack' } : p)) });
  s.show(POWER_BUILDS.fuseCar());
  s.drive(8, 0, ['powerFuse', 'powerFuseWhy']);
  s.change(pack(s.robot));
  assert.deepEqual(s.ep()[0].slice(0, 5), ['powerShare', 'fixed', 'bigger', 0, 'h'], 'fixed with Hannes\'s hint ("add a battery"), the way it said');
  s.drive(20, 0);
  assert.equal(s.ep()[0][1], 'confirmed');

  const t = session();
  t.show(POWER_BUILDS.fuseCar());
  t.drive(8, 0, ['powerFuse']);
  t.change({ ...t.robot, parts: t.robot.parts.filter(p => p.n !== 7 && p.n !== 8), wires: t.robot.wires.filter(w => w.to < 7) });
  assert.deepEqual(t.ep()[0].slice(0, 5), ['powerShare', 'fixed', 'fewer', 0, ''], 'two wheels off: under the fuse (no hint was shown)');
  t.drive(20, 0, ['powerSag']);
  assert.equal(t.ep()[0][1], 'fixed', 'it still sags: the drive confirms nothing');
  assert.equal(t.ep().at(-1)[0], 'powerShare', '…and the sag is met');
});

test('in physics, through the diary: the fuse car trips its fuse, gets a power pack, drives 20 s without a trip – confirmed', async () => {
  const store = new Map(), clock = new Date('2027-01-18T14:00:00');
  const diary = createDiary({ storage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) }, key: 'd', now: () => clock, later: fn => fn() });
  const fuse = POWER_BUILDS.fuseCar(), pack = { ...fuse, parts: fuse.parts.map(p => (p.part === 'power-aa' ? { ...p, part: 'power-pack' } : p)) };
  diary.robot(fuse.id, F(fuse), 'show');
  diary.opened('hall');
  for (const kind of await powerDrive(fuse, 3)) if (kind === 'trip') diary.said('powerFuse');   // (the hall's POWER_SAYS: a trip → "powerFuse")
  diary.closed('hall');
  diary.drive(fuse.id, { seconds: 3, lift: 0 });
  diary.robot(pack.id, F(pack), 'change');
  diary.opened('hall');
  for (const kind of await powerDrive(pack, 20)) if (kind === 'trip') diary.said('powerFuse');
  diary.drive(pack.id, { seconds: 20, lift: 0 });
  const book = JSON.parse(store.get('d'));
  assert.deepEqual(book.days.at(-1).ep, [['powerShare', 'confirmed', 'bigger', 0, '', '', 'powerFuse']]);
  assert.ok(book.detail.at(-1).notes['fuse:'][0] >= 1, 'the fuse is noted too');
});

test('his own way: the fuse hint says "add a battery", he took parts off', () => {
  const s = session();
  s.show(POWER_BUILDS.fuseCar());
  s.drive(8, 0, ['powerFuse', 'powerFuseWhy']);
  s.change({ ...s.robot, parts: s.robot.parts.filter(p => p.n !== 7 && p.n !== 8), wires: s.robot.wires.filter(w => w.to < 7) });
  assert.deepEqual(s.ep()[0].slice(0, 5), ['powerShare', 'fixed', 'fewer', 0, 'ho']);
});

test('no power → wired the next day: fixed on a later day; with the line on screen it was with a hint, resting it was not', () => {
  for (const shown of [true, false]) {
    const s = session(), cut = removeWire(starterRobot(), 3, 1);
    s.show(cut);
    s.learn.hall();
    s.say('noPowerWheels', shown);
    s.learn.drive(cut.id, { seconds: 4, lift: 0 });
    s.wait(24 * 60);
    s.show(cut);
    s.change(addWire(s.robot, 3, 1));
    assert.deepEqual(s.ep(), [['wire', 'fixed', 'wired', 0, shown ? 'hl' : 'l', '2027-01-18', 'noPowerWheels']], `shown: ${shown}`);
    assert.deepEqual(s.mind.ideas.wire, shown ? ['2027-01-18', '2027-01-19', ''] : ['2027-01-18', '2027-01-19', '2027-01-19'],
      'without a hint on a later day it is known');
    s.drive();
    assert.deepEqual(s.ep().map(e => e[1]), ['fixed'], 'the next drive does not count the same wire as "used without a problem"');
  }
});

test('a new servo wired before its first drive, on a later day than wires were met, with no wire line: known', () => {
  const s = session(), cut = removeWire(starterRobot(), 3, 1);
  s.show(cut);
  s.drive(4, 0, ['noPowerWheels']);
  s.change(addWire(s.robot, 3, 1));
  s.wait(2 * 24 * 60);
  s.show(s.robot);
  const { robot, n } = addPart(s.robot, { part: 'servo-disk', on: [2, 'right'], turn: 1 });
  s.change(robot);
  s.change(addWire(s.robot, 3, n));
  s.drive();
  assert.deepEqual(s.ep(), [['wire', 'known', 'wired', 0, '', '', '']]);
  assert.equal(s.mind.ideas.wire[2], '2027-01-20');

  const t = session(), u = session();                    // the same with a wire line on screen first, or on the day wires were met
  for (const x of [t, u]) {
    x.show(cut);
    x.drive(4, 0, ['noPowerWheels']);
    x.change(addWire(x.robot, 3, 1));
    if (x === t) x.wait(24 * 60);
    x.show(x.robot);
    const add = addPart(x.robot, { part: 'servo-disk', on: [2, 'right'], turn: 1 });
    x.change(add.robot);
    if (x === t) x.say('needWireArm');
    x.change(addWire(x.robot, 3, add.n));
    x.drive();
    assert.ok(!x.ep().some(e => e[1] === 'known'), x === t ? 'a wire line was shown' : 'wires were met today');
  }
});

test('too heavy → lifting something lighter (no change) stays open; a short arm in place of the long one fixes it', () => {
  const s = session();
  s.show(ROBOTS.longArm());
  s.drive(10, 1, ['tooHeavy', 'tooHeavyLong']);
  s.drive(10, 3);
  assert.equal(s.mind.open.length, 1, 'still open');
  assert.equal(s.mind.open[0].t, 1, 'one more try');
  s.change({ ...s.robot, parts: s.robot.parts.map(p => (p.part === 'arm-long' ? { ...p, part: 'arm-short' } : p)) });
  assert.deepEqual(s.ep()[0].slice(0, 5), ['armLoad', 'fixed', 'shorter', 1, 'h']);
  s.drive(10, 2);
  assert.equal(s.ep()[0][1], 'confirmed');
});

test('too heavy for a Servó → a Kraftservó in its place (taken off, put on, the arms back): fixed by a stronger servo', () => {
  const s = session();
  s.show(ROBOTS.longReach());
  s.drive(10, 1, ['tooHeavy', 'tooHeavyFar', 'strongServoTry']);
  const servo = s.robot.parts.find(p => p.part === 'servo-disk'), arms = s.robot.parts.filter(p => p.n > servo.n);
  /** Put servo `part` where the Servó was, then its arms and their load back on it, as he does it: one part at a time. */
  const rebuild = part => {
    const added = addPart(s.robot, { part, on: servo.on, turn: servo.turn }), now = new Map([[servo.n, added.n]]);
    s.change(added.robot);
    if (part === 'servo-strong') assert.equal(s.mind.open.length, 1, 'a bare Kraftservó carries nothing yet: not a fix');
    for (const a of arms) {
      const arm = addPart(s.robot, { part: a.part, on: [now.get(a.on[0]), a.on[1]], turn: a.turn });
      now.set(a.n, arm.n);
      s.change(arm.robot);
    }
    return added.n;
  };
  s.change(removePart(s.robot, servo.n).robot);
  assert.equal(s.mind.open.length, 1, 'the servo and its arms taken off: no servo lifts there, nothing is fixed');
  rebuild('servo-disk');
  assert.equal(s.mind.open.length, 1, 'a Servó again with the same arms: still open');
  for (let i = 0; i <= arms.length; i++) s.undo();
  const n = rebuild('servo-strong');
  const load = () => s.ep().find(e => e[0] === 'armLoad');
  assert.deepEqual(load().slice(0, 3), ['armLoad', 'fixed', 'stronger'], 'a Kraftservó where the Servó was, carrying the same arms: a stronger servo');
  assert.equal(load()[4], 'h', 'as Hannes said (not his own way)');
  s.drive(10, 2);
  assert.equal(load()[1], 'confirmed', 'it lifts on the next drive without "too heavy"');
  assert.equal(F(s.robot).arms.find(a => a.n === n).strength, 2);
});

test('build → test → change loops, new parts, an arm turned to lift, goals shown and done, a snap and a grip after misses', () => {
  const s = session();
  s.show(starterRobot());
  s.change(turnPart(s.robot, 5));                          // 1: a change …
  s.drive(12, 0);                                          // … a drive …
  s.wait(3);
  s.change(turnPart(s.robot, 5));                          // … a change: one loop
  s.drive(5, 0);                                           // too short a drive
  s.change(turnPart(s.robot, 5));
  s.drive(12, 0);
  s.wait(LEARN.loop + 1);
  s.change(turnPart(s.robot, 5));                          // too long after the change before
  assert.equal(s.line().loops, 1);
  s.change(addPart(s.robot, { part: 'mover-caster', on: [1, freeSockets(s.robot).find(f => f.n === 1).socket] }).robot);
  assert.deepEqual(s.line().new, ['mover-caster'], 'the caster is new; the starter\'s own parts are not');
  s.learn.shown('goalArm');
  s.learn.shown('goalArm');
  s.learn.shown('goalDrive');
  s.drive();
  assert.deepEqual(s.line().goals, [2, 1], 'two goals shown (the same one twice counts once), "drive" done');
  for (let i = 0; i < 4; i++) s.learn.missed();
  s.learn.got('snap', 'claw');
  s.learn.missed();
  s.learn.got('snap', 'claw');
  for (let i = 0; i < 5; i++) s.learn.missed('grip');
  s.learn.got('grip', 'pin');
  assert.deepEqual(s.ep().filter(e => e[0] === 'snap' || e[0] === 'grip'), [['snap', 'fixed', 'claw', 4, '', '', ''], ['grip', 'fixed', 'pin', 5, '', '', '']],
    'a snap after 4 misses, a grip after 5 (counted apart); one miss before a snap is nothing');
  s.learn.tried('moon');
  s.learn.tried('moon');
  assert.ok(s.line().ex.includes('moon') && s.line().ex.filter(x => x === 'moon').length === 1);
});

test('asking for help is noted; an episode open longer than a week is dropped; another robot sets it aside', () => {
  const s = session();
  s.show(POWER_BUILDS.fuseCar());
  s.drive(8, 0, ['powerFuse']);
  s.learn.asked();
  s.show(starterRobot());
  assert.equal(s.mind.open[0].s, 1, 'set aside');
  s.show(POWER_BUILDS.fuseCar());
  s.change({ ...s.robot, parts: s.robot.parts.map(p => (p.part === 'power-aa' ? { ...p, part: 'power-pack' } : p)) });
  assert.equal(s.ep()[0][4], 'as');
  s.show(ROBOTS.noCaster());
  s.drive(3, 0, ['tipped']);
  s.wait(8 * 24 * 60);
  s.show(starterRobot());
  s.drive(3, 0, ['tooHeavy']);
  assert.deepEqual(s.mind.open.map(e => e.k), ['armLoad'], 'the week-old balance episode is gone');
});

test('stages only move forward, and the ideas the watcher knows all have their lines', () => {
  const s = session();
  s.show(ROBOTS.noCaster());
  s.drive(3, 0, ['tipped']);
  s.change(addPart(s.robot, { part: 'mover-caster', on: [1, 'bottom-front'] }).robot);
  s.wait(24 * 60);
  s.show(s.robot);
  s.change(removePart(s.robot, s.robot.parts.find(p => p.part === 'mover-caster').n).robot);
  s.drive(3, 0, ['tipped']);
  s.change(addPart(s.robot, { part: 'mover-caster', on: [1, 'bottom-front'] }).robot);
  assert.deepEqual(s.mind.ideas.balance, ['2027-01-18', '2027-01-18', '2027-01-19'], 'solved without a hint on a later day than met: known');
  for (const [k, idea] of Object.entries(IDEAS)) assert.ok(idea.course || (idea.opens.length && idea.hints.length && idea.base && idea.fix), k);
  for (const [k, idea] of Object.entries(IDEAS)) assert.ok(T.report.ideas[k]?.name && T.report.ideas[k].ask?.length === 2, `${k} has its words`);
});

test('random play: every claim has a change behind it that fixes the problem in the facts, none comes from undo', () => {
  const LINES = ['tipped', 'powerFuse', 'powerSag', 'tooHeavy', 'powerEmpty', 'noPowerWheels', 'noPowerArm', 'tipsRest', 'powerFuseWhy', 'goalWire'];
  const PARTS_TO_ADD = ['mover-wheel', 'mover-caster', 'servo-disk', 'servo-strong', 'arm-long', 'arm-short', 'claw', 'power-aa', 'power-pack'];
  let total = 0;
  const SEEDS = 8;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const random = createRng(seed), rng = () => random.range(0, 1), s = session(), pick = list => list[Math.floor(rng() * list.length)], seen = new Set();
    const met = new Map();                       // idea → the robot's facts when he last met it (a new 'met' entry)
    s.show(pick([starterRobot(), ROBOTS.noCaster(), POWER_BUILDS.fuseCar(), ROBOTS.longArm()]));
    for (let step = 0; step < 120; step++) {
      const was = s.robot, roll = rng();
      let move = 'change';
      s.wait(rng() * 0.5);
      if (roll < 0.3) {
        const free = freeSockets(s.robot), at = free.length && pick(free);
        if (at) s.change(addPart(s.robot, { part: pick(PARTS_TO_ADD), on: [at.n, at.socket], turn: Math.floor(rng() * 4) }).robot);
      } else if (roll < 0.45 && s.robot.parts.length > 2) s.change(removePart(s.robot, pick(s.robot.parts.slice(1)).n).robot);
      else if (roll < 0.55) {
        const sources = s.robot.parts.filter(p => p.part.startsWith('power')), users = s.robot.parts.filter(p => p.n > 1);
        if (sources.length) s.change(addWire(s.robot, pick(sources).n, pick(users).n));
      } else if (roll < 0.65 && s.robot.wires.length) { const w = pick(s.robot.wires); s.change(removeWire(s.robot, w.from, w.to)); }
      else if (roll < 0.8) { move = 'undo'; try { s.undo(); } catch { s.show(was); } }
      else if (roll < 0.95) { move = 'drive'; s.drive(rng() * 30, rng() * 3, [pick(LINES), pick(LINES)]); }
      else { move = 'say'; s.say(pick(LINES), rng() < 0.5); }
      // every new claim: made by a change (never an undo or a line), and the robot is better at the idea than when he
      // met the problem (checked again here, from the facts alone)
      s.ep().forEach((e, i) => {
        const key = `${i}:${e[1]}`;
        if (seen.has(key)) return;
        seen.add(key);
        if (e[1] === 'met') met.set(e[0], F(s.robot));
        if (!claims([e]).length) return;
        total++;
        assert.equal(move, e[1] === 'confirmed' ? 'drive' : 'change', `seed ${seed} step ${step}: ${e}`);
        if (e[1] === 'fixed') assert.ok(BETTER[e[0]](met.get(e[0]), F(s.robot)), `seed ${seed} step ${step}: not better than when he met it (${e})`);
      });
    }
    assert.ok(!s.ep().some(e => e[1] === 'known'), 'no "known" in one day of random play');
  }
  console.log(`  random play: ${total} claims in ${SEEDS} sessions of 120 moves, each with its change`);
});
