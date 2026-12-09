/* Unit tests for Gírval part 2, picking a gear (src/workshop/edit.js gearPart, the gate's `gear`, the once-only tip, the
   lesson c8-gears in src/learn/lessons/hjolin.js and the chapter's card): the gear button gives the wheels of a kind the
   next gear and one undo takes it back; a wheel swapped for a part with no wheel motor loses it; a lesson step lends the
   button only where it names it; the lesson is played the way a child plays it – a fast gear wins the race and stalls on the
   hill with five crates, only the strong gear pushes all five over – and Hannes's lines are those of what really happened.
   Run: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { T, lineOf } from '../../src/text/is.js';
import { LESSONS, CHAPTERS, atBand, lessonProblems } from '../../src/learn/course.js';
import { EXAMPLES } from '../../src/learn/stage.js';
import { createAllow, fits, only, ALL } from '../../src/learn/allow.js';
import { gearPart, gearing, nextGear, swapPart, mirrorPart, createHistory } from '../../src/workshop/edit.js';
import { buildRobot } from '../../src/parts/build.js';
import { robotFacts } from '../../src/workshop/facts.js';
import { createBench } from '../../src/workshop/bench.js';
import { freshState } from '../../src/core/save.js';
import { starterRobot } from '../../src/parts/starter.js';
import { freshHelp, startSession, mayTip, didIt, TIPS } from '../../src/core/help.js';
import { createLearner, freshMind, freshLine } from '../../src/core/learn.js';
import { ICONS } from '../../src/ui/icons.js';
import { choicePicture } from '../../src/ui/guesses.js';
import { setUp, play } from './lessonrig.mjs';

const L = id => LESSONS.get(id);
/** What Hannes said so far, in words. */
const words = s => s.said.map(lineOf);
/** A line of c8-gears' steps. */
const line = key => T.lessons['c8-gears'].steps[key];
/** The gears of a robot's parts, by part number. */
const gearsOf = robot => Object.fromEntries(robot.parts.filter(p => p.gear).map(p => [p.n, p.gear]));

test('the gear button gives the wheels of its kind the next gear: none → Hratt → Sterkt → none, all four Hjól together, the other parts untouched', () => {
  assert.deepEqual([undefined, 'fast', 'strong'].map(nextGear), ['fast', 'strong', undefined]);
  let robot = EXAMPLES.racer();
  assert.deepEqual(gearing(robot, 2), [2, 3, 4, 5], 'a tap on one wheel reaches every Hjól');
  for (const [now, want] of [['fast', 'fast'], ['strong', 'strong'], [undefined, undefined]]) {
    const next = gearPart(robot, 2);
    robot = next.robot;
    assert.deepEqual(next.ns, [2, 3, 4, 5]);
    assert.deepEqual(gearsOf(robot), want ? { 2: now, 3: now, 4: now, 5: now } : {}, `${now}`);
  }
  assert.ok(robot.parts.every(p => !Object.hasOwn(p, 'gear')), 'no gear: the key is gone, as in a robot that never had one');
  // a Stórhjól robot's wheels are their own kind; a brain, a battery and a plate have no wheel motor: nothing happens, the same robot comes back
  const mixed = { ...EXAMPLES.racer(), parts: [...EXAMPLES.racer().parts, { n: 20, part: 'mover-wheel-big', on: [1, 'bottom-front'], turn: 0 }] };
  assert.deepEqual(gearing(mixed, 20), [20], 'a Stórhjól is not a Hjól');
  for (const n of [1, 6, 7]) {
    const out = gearPart(EXAMPLES.racer(), n);
    assert.deepEqual(out.ns, [], `part ${n}`);
    assert.equal(out.robot.parts.length, 7);
  }
  assert.deepEqual(gearPart(EXAMPLES.racer(), 99).ns, [], 'a part that is not there');
  // the ready car's own wheels are the base part
  const car = gearPart(starterRobot(), 1);
  assert.deepEqual(car.ns, [1]);
  assert.equal(car.robot.parts[0].gear, 'fast');
});

test('a mirror copy of a geared wheel carries its gear; a wheel swapped for another driven wheel keeps it, for a free wheel (no motor) loses it – and the build makes a cog only on the geared ones', () => {
  const car = { ...EXAMPLES.racer() }, geared = gearPart(car, 2).robot;
  const swapped = swapPart(geared, 2, 'mover-wheel-big');
  assert.deepEqual(swapped.ns.sort(), [2, 3], 'a mirrored pair swaps together');
  assert.deepEqual(gearsOf(swapped.robot), { 2: 'fast', 3: 'fast', 4: 'fast', 5: 'fast' }, 'Hjól for Stórhjól: still geared');
  const free = swapPart(geared, 2, 'mover-wheel-free');
  assert.deepEqual(free.ns.sort(), [2, 3]);
  assert.deepEqual(gearsOf(free.robot), { 4: 'fast', 5: 'fast' }, 'a free wheel has no motor to gear: the gear goes with the swap');
  const reports = [];
  buildRobot(free.robot, (...a) => reports.push(a));
  assert.deepEqual(reports, [], 'and nothing is reported (RA-S06 is for data a damaged save brought)');
  const copy = mirrorPart(geared, 2);
  assert.equal(copy.why, 'side', 'both sides of the plate already have a wheel');
  const lone = { ...EXAMPLES.racer(), parts: EXAMPLES.racer().parts.filter(p => p.n !== 3 && p.n !== 5), wires: [] };
  lone.parts.find(p => p.n === 2).gear = 'strong';
  const twin = mirrorPart(lone, 2);
  assert.ok(!twin.why && twin.ns.length === 1);
  assert.equal(twin.robot.parts.find(p => p.n === twin.ns[0]).gear, 'strong', 'the copy is geared like the wheel');
  const cogs = robot => { let n = 0; buildRobot(robot, () => {}).group.traverse(o => { if (o.isMesh && o.geometry?.index) n += o.geometry.index.count / 3; }); return n; };
  assert.ok(cogs(geared) > cogs(car) + 400, 'a cog is drawn on each geared wheel');
  assert.equal(cogs(gearPart(gearPart(gearPart(car, 2).robot, 2).robot, 2).robot), cogs(car), 'no gear: exactly the robot as it was');
  assert.ok(cogs(gearPart(car, 2).robot) < cogs(gearPart(gearPart(car, 2).robot, 2).robot) + 4000, 'the big cog is not a big cost');
});

test('one gear change is one undo step on the workbench', () => {
  const game = { state: { ...freshState(), robots: [{ ...EXAMPLES.racer(), id: 'r1' }] }, persist() {} };
  const bench = createBench({ game, shop: { showRobot: r => buildRobot(r, () => {}), assemble: () => null }, calm: () => true });
  bench.show();
  const was = bench.robot;
  bench.change(gearPart(bench.robot, 2).robot);
  assert.deepEqual(gearsOf(bench.robot), { 2: 'fast', 3: 'fast', 4: 'fast', 5: 'fast' });
  assert.ok(game.state.robots[0].parts.some(p => p.gear), 'saved at once');
  bench.change(gearPart(bench.robot, 2).robot);
  assert.deepEqual(gearsOf(bench.robot), { 2: 'strong', 3: 'strong', 4: 'strong', 5: 'strong' });
  assert.ok(bench.undo());
  assert.deepEqual(gearsOf(bench.robot), { 2: 'fast', 3: 'fast', 4: 'fast', 5: 'fast' }, 'one tap back');
  assert.ok(bench.undo());
  assert.deepEqual(gearsOf(bench.robot), {});
  assert.deepEqual(bench.robot.parts, was.parts);
  assert.ok(createHistory().canUndo === false);
});

test('the gate: free play allows a gear change; a lesson step only where it names the wheel (the button, the change, a tap on the part) – and no other change slips through with it', () => {
  const robot = EXAMPLES.racer(), geared = gearPart(robot, 2).robot;
  const a = createAllow();
  assert.ok(a.act('gear', 2) && a.tap(2) && fits(ALL, robot, geared), 'free play');
  a.set({ buttons: ['test'] });                                                     // a step that names no gear
  assert.ok(!a.act('gear', 2) && !a.edit(robot, geared), 'a step without the gear: the button is asleep and the change refused');
  assert.ok(!a.tap(2), 'and a tap on the wheel opens nothing');
  a.set({ gear: [2, 3, 4, 5], buttons: ['test'] });
  assert.ok(a.act('gear', 2) && a.act('gear', 5) && !a.act('gear', 1));
  assert.ok(a.tap(2) && !a.tap(1) && !a.tap(6), 'a tap opens the round menu on the wheels only');
  assert.ok(a.edit(robot, geared), 'the gear change goes through');
  assert.ok(!a.act('turn', 2) && !a.act('mirror', 2) && !a.act('remove', 2) && !a.act('info', 2), 'the menu offers only the gear button');
  const turned = { ...geared, parts: geared.parts.map(p => (p.n === 2 ? { ...p, turn: 1 } : p)) };
  assert.ok(!a.edit(robot, turned), 'a turn is not allowed with it');
  const some = { ...robot, parts: robot.parts.map(p => (p.n === 2 ? { ...p, gear: 'fast' } : p)) };
  assert.ok(a.edit(robot, some), 'one wheel alone passes the gate too (a share code can carry odd gears)');
  const half = createAllow();
  half.set({ gear: [2, 3], buttons: ['test'] });
  assert.ok(!half.edit(robot, geared), 'a change that reaches a wheel the step did not name is refused');
  assert.ok(only({ gear: [] }).gear.length === 0);
});

test('Hannes says the idea of the gears once – the first time he gives a wheel a gear – and never again', () => {
  assert.equal(TIPS.gearTip, 'once');
  assert.ok(T.hannesSays.gearTip);
  const help = freshHelp();
  assert.equal(mayTip(help, startSession(help), 'gearTip', 0, false), true, 'at once, no waiting');
  assert.equal(mayTip(help, startSession(help), 'gearTip', 0, false), true, 'until he has given a wheel a gear');
  didIt(help, 'gearTip');
  for (let i = 0; i < 3; i++) assert.equal(mayTip(help, startSession(help), 'gearTip', 0, false), false, `session ${i}: never again`);
  const busy = freshHelp();
  assert.equal(mayTip(busy, startSession(busy), 'gearTip', 0, true), false, 'not while he drives');
});

test('the gear icons and the guess pictures are drawn: a small cog, a big cog and no cog (a dotted one) – three different pictures', () => {
  for (const name of ['cogNone', 'cogSmall', 'cogBig']) assert.ok(ICONS[name].length > 40, name);
  assert.notEqual(ICONS.cogSmall, ICONS.cogBig);
  const predict = L('c8-gears').predict, pictures = predict.choose.map(c => choicePicture(predict, c));
  assert.equal(new Set(pictures).size, 3);
  assert.ok(pictures.every(p => p.includes('circle')), 'each is a wheel');
  assert.ok(!pictures[0].includes('gold') && pictures[0].includes('class="f"'), 'Hratt: a cyan cog, as on the wheel and the button');
  assert.ok(pictures[2].includes('class="gold f"') && !pictures[1].includes('gold'), 'Sterkt: a gold cog; no gear: none');
});

test('c8-gears is a lesson of chapter 8 before the hill, with its words, its guess in three pictures and a drawing for the why card', () => {
  const lessons = CHAPTERS.find(c => c.id === 'hjolin').lessons.map(l => l.id);
  assert.ok(lessons.indexOf('c8-gears') > lessons.indexOf('c8-grip') && lessons.indexOf('c8-gears') === lessons.indexOf('c8-hill') - 1);
  assert.deepEqual(lessonProblems(L('c8-gears'), T.lessons), []);
  for (const band of [1, 2]) {
    const r = atBand(L('c8-gears'), band);
    assert.equal(r.steps.filter(s => s.guess).length, 1, `band ${band}: one guess`);
    assert.deepEqual(r.predict.choose, ['gFast', 'gNone', 'gStrong'], 'small cog, no cog, big cog');
    assert.equal(r.predict.answer, 'gStrong');
  }
  assert.equal(atBand(L('c8-gears'), 1).steps.findIndex(s => s.guess), 1, 'band 1: the guess comes after a first drive up the hill with no gear');
  assert.equal(atBand(L('c8-gears'), 2).steps.findIndex(s => s.guess), 2, 'band 2: after the race, before the hill');
  assert.equal(lineOf('lessons.chapters.hjolin.card'), T.lessons.chapters.hjolin.card);
  assert.equal(T.lessons.chapters.hjolin.card, 'Nú velur þú gír á hvert hjól!');
  assert.equal(CHAPTERS.find(c => c.id === 'hjolin').prize, 'gear');
  assert.ok(ICONS.gear, 'the card shows the gear icon');
});

test('c8-gears, band 1: first he drives the plain car up and sees it stall, then guesses – no gear and Hratt get nowhere ("too heavy", back to pick again), the hint after two, and Sterkt pushes all five over', async () => {
  const s = setUp(L('c8-gears'), { band: 1, guess: 'gFast' });
  assert.equal(s.lesson.step.say, 'tryHill', 'the lesson opens in the hall: the car and the five crates, nothing to guess yet');
  assert.equal(s.lesson.guess, '', 'no guess before he has seen anything');
  await play(s, [['drive', 0, 0, 1], ['drive', 1, 0, 14]]);
  assert.ok(words(s).includes(line('stall')), 'it stalls: "too heavy! pick a gear"');
  assert.ok(!words(s).includes(line('tooHeavy')), 'the first look is not a miss');
  s.hall?.leave();
  assert.equal(s.lesson.step.say, 'pickHill');
  assert.equal(s.lesson.guess, 'gFast', 'the guess is asked now, about what he saw');
  assert.deepEqual(s.lesson.choices, ['gFast', 'gNone', 'gStrong'], 'the three pictures, and none of them is marked');
  assert.deepEqual(gearsOf(s.bench.robot), {}, 'the gear car starts with no gear on its wheels');
  // no gear: the plain car cannot push five crates up
  await play(s, [['hall'], ['drive', 0, 0, 1], ['drive', 1, 0, 14]]);
  assert.ok(!s.done);
  assert.equal(s.lesson.step.say, 'pickHill', 'back to the workshop to pick again');
  assert.ok(words(s).includes(line('tooHeavy')), 'Hannes says it is too heavy');
  s.hall?.leave();
  // Hratt: the car is quicker and weaker – it stalls too
  await play(s, [['gear', 2], ['hall'], ['drive', 0, 0, 1], ['drive', 1, 0, 14]]);
  assert.deepEqual(gearsOf(s.bench.robot), { 2: 'fast', 3: 'fast', 7: 'fast', 8: 'fast' }, 'every driven wheel got the same gear');
  assert.ok(!s.done, 'Hratt stalls');
  assert.equal(s.lesson.step.say, 'pickHill');
  assert.equal(lineOf(s.said.at(-1)), T.lessons['c8-gears'].steps.hintStrong, 'after two tries the strong gear is pointed out');
  assert.equal(s.pointed.at(-1), 'part:2');
  s.hall?.leave();
  // Sterkt: all five
  await play(s, [['gear', 2], ['hall'], ['drive', 0, 0, 1], ['drive', 1, 0, 16]]);
  assert.deepEqual(gearsOf(s.bench.robot), { 2: 'strong', 3: 'strong', 7: 'strong', 8: 'strong' });
  assert.ok(s.done, 'Sterkt pushes five crates over the hill');
  assert.deepEqual([s.done.guess, s.done.result], ['gFast', 'gStrong'], 'a wrong guess is fine: what happened is the strong gear');
  assert.equal(lineOf(s.said.at(-1)), T.lessons['c8-gears'].done);
  assert.deepEqual(s.refused, []);
  s.hall.leave();
});

test('c8-gears, band 1: only Sterkt clears the five crates – the solve script (two taps) does it in one go', async () => {
  const s = setUp(L('c8-gears'), { band: 1, guess: 'gStrong' });
  await play(s, L('c8-gears').solve);
  assert.ok(s.done);
  assert.equal(s.done.guess, 'gStrong');
  assert.ok(s.lesson.guessed, 'a right guess');
  assert.deepEqual(s.refused, []);
  s.hall.leave();
});

test('a child who looks at the hall for a while before he holds the arrow is not told "too heavy": time spent not driving never counts as a stuck try (c8-gears and c8-hill share the check)', async () => {
  for (const wait of [0, 4, 9]) {
    const s = setUp(L('c8-gears'), { band: 1 });
    await play(s, [['drive', 0, 0, 1], ['drive', 1, 0, 14], ['gear', 2], ['gear', 2], ['hall']]);
    s.hall.run(wait);
    s.hall.run(16, { up: 1 });
    assert.ok(s.done, `Sterkt after ${wait} s of looking`);
    s.hall.leave();
  }
  const slow = setUp(L('c8-hill'), { band: 1 });
  await play(slow, [['drive', 0, 0, 0.3], ['drive', 1, 0, 16], ...atBand(L('c8-hill'), 1).solve.slice(1, 4), ['hall']]);
  slow.hall.run(8);
  slow.hall.run(16, { up: 1 });
  assert.ok(slow.done, 'the Lokaverk too: wheels and a weight, then a long look, then the climb');
  slow.hall.leave();
});

test("c8-gears, band 2: Hratt wins the race against Hannes's plain car, with Hannes saying so – then the hill (the guess is asked there) and only Sterkt does it", async () => {
  const record = atBand(L('c8-gears'), 2), s = setUp(L('c8-gears'), { band: 2, guess: 'gNone' });
  assert.equal(s.lesson.step.say, 'pickRace');
  assert.equal(s.lesson.phase, 'step', 'no guess card before the race');
  assert.deepEqual(Object.keys(gearsOf(s.bench.robot)), [], "Hannes's race car");
  await play(s, record.solve.slice(0, 2));
  assert.equal(s.lesson.step.say, 'race');
  await play(s, [['drive', 1, 0, 6]]);
  assert.equal(s.lesson.step.say, 'pickHill', 'the race is done');
  assert.ok(words(s).includes(line('raceWon')), 'Hannes says what really happened');
  assert.equal(s.lesson.guess, 'gNone', 'the guess was asked as the hill opened');
  assert.deepEqual(gearsOf(s.bench.robot), {}, 'the hill gets his car fresh');
  assert.ok(!s.done);
  s.hall?.leave();
  await play(s, record.solve.slice(3));
  assert.ok(s.done);
  assert.deepEqual([s.done.guess, s.done.result], ['gNone', 'gStrong']);
  assert.deepEqual(s.refused, []);
  s.hall.leave();
});

test("c8-gears, band 2: the race tells what happened – Sterkt: Hannes won, no gear: a tie, and each sends him back to pick another gear (never a fail)", async () => {
  for (const [taps, said] of [[2, 'raceSlow'], [0, 'raceTie']]) {
    const s = setUp(L('c8-gears'), { band: 2 });
    await play(s, [...Array(taps).fill(['gear', 2]), ['hall'], ['drive', 1, 0, 6]]);
    assert.equal(s.lesson.step.say, 'pickRace', `${said}: back to pick again`);
    assert.ok(words(s).includes(line(said)), said);
    assert.ok(!words(s).includes(line('raceWon')));
    assert.ok(!s.done);
    // the second try, the fast gear (his gear stays as he left it: from Sterkt two taps more get to Hratt): it wins
    await play(s, [...Array(taps ? 2 : 1).fill(['gear', 2]), ['hall'], ['drive', 1, 0, 6]]);
    assert.equal(s.lesson.step.say, 'pickHill', `${said}: then Hratt wins`);
    assert.ok(words(s).includes(line('raceWon')));
    assert.deepEqual(s.refused, []);
    s.hall?.leave();
  }
});

test('the race and the hill numbers the lesson stands on: Hratt wins the 13 squares by a fifth of a second, Sterkt takes a second and a half longer – the plain car is the same as Hannes', async () => {
  const times = {};
  for (const gear of ['fast', undefined, 'strong']) {
    const s = setUp(L('c8-gears'), { band: 2 });
    await play(s, [...(gear === 'fast' ? [['gear', 2]] : gear ? [['gear', 2], ['gear', 2]] : []), ['hall']]);
    const rival = s.hall.look.look.rival;
    assert.ok(rival, 'Hannes’s car stands in the next lane');
    let mine = 0, other = 0;
    for (let i = 0; i < 6 / 0.016667 && !(mine && other); i++) {
      s.hall.step({ up: 1 });
      const look = s.hall.look.look;
      if (!mine && look.fz <= s.hall.course.z) mine = look.tick;
      if (!other && look.rival.z <= s.hall.course.z) other = look.tick;
    }
    times[gear ?? 'plain'] = [mine, other].map(t => +(t / 60).toFixed(2));
    s.hall.leave();
  }
  const [fast, plain, strong] = [times.fast, times.plain, times.strong];
  assert.ok(Math.abs(plain[0] - plain[1]) <= 0.1, `no gear is a tie: ${plain}`);
  assert.ok(fast[1] - fast[0] >= 0.15, `Hratt wins: ${fast}`);
  assert.ok(strong[0] - strong[1] >= 0.8, `Sterkt crawls: ${strong}`);
});

test('Námsferill: the idea "gears" is met by the lesson and known when he gives a wheel of his own a gear on a later day (not a lesson robot, not the same day)', () => {
  let clock = new Date('2027-02-01T10:00:00');
  const mind = freshMind(), lines = new Map();
  const line = () => { const d = '2027-02-0' + clock.getDate(); if (!lines.has(d)) lines.set(d, freshLine(d)); return lines.get(d); };
  const learn = createLearner({ mind, line, now: () => clock });
  const facts = robot => robotFacts(buildRobot(robot, () => {}));
  const own = { ...EXAMPLES.racer(), id: 'mine' }, geared = { ...gearPart(own, 2).robot, id: 'mine' };
  learn.robot('mine', facts(own), 'show');
  learn.lesson('gears', 'c8-gears', { visits: 3 });
  assert.deepEqual(mind.ideas.gears.map(Boolean), [true, true, false], 'met and solved');
  learn.robot('mine', facts(geared), 'change');
  assert.ok(!mind.ideas.gears[2], 'the same day: not yet');
  clock = new Date('2027-02-02T10:00:00');
  const lesson = { ...gearPart(EXAMPLES.gearCar(), 2).robot, id: 'lesson-gear-car' };
  learn.robot('lesson-gear-car', facts(lesson), 'change');
  assert.ok(!mind.ideas.gears[2], "a lesson's own car does not count");
  learn.robot('mine', facts(geared), 'change');
  assert.ok(mind.ideas.gears[2], 'on his own robot on a later day: known');
  assert.equal(facts(geared).gears, 4);
  assert.equal(facts(own).gears, 0);
});

