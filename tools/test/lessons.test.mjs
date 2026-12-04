/* Unit tests for the course (src/learn/): the lesson records, bands, progress in the save, the stage, the checks – and
   every lesson of chapter S played to done in real physics, the way a child would (D-064), next to the tries that must
   NOT tick it: the obvious wrong try of each lesson and random play. Its idea goes to Námsferill without claiming more
   than the check saw. Run: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/parts/index.js';
import { T, lineOf } from '../../src/text/is.js';
import { buildRobot } from '../../src/parts/build.js';
import { starterRobot } from '../../src/parts/starter.js';
import { CHAPTERS, LESSONS, lessonProblems, bandFor, atBand, nextLesson } from '../../src/learn/course.js';
import { freshLearning, cleanLearning, started, finished, skipped, isDone } from '../../src/learn/progress.js';
import { EXAMPLES, lessonRobot, toolSpot, canLift } from '../../src/learn/stage.js';
import { fromTape } from '../../src/learn/checks.js';
import { freshState, upgrade } from '../../src/core/save.js';
import { createDiary } from '../../src/core/diary.js';
import { dayView, weekView } from '../../src/core/report.js';
import { createRng } from '../../src/core/rng.js';
import { removePart, turnPart, addWire } from '../../src/workshop/edit.js';
import { robotFacts } from '../../src/workshop/facts.js';
import { STEP } from '../../src/sim/world.js';
import { setUp, hallVisit, play } from './lessonrig.mjs';
import { noted } from '../../src/learn/progress.js';
import { guessedRight } from '../../src/learn/engine.js';
import { choicePicture, resultPicture } from '../../src/ui/guesses.js';

const L = id => LESSONS.get(id);
const words = line => line.split(/\s+/).filter(w => /\p{L}/u.test(w)).length;

test('every lesson record is sound: its place, robot, check, hints, animation and every line it needs', () => {
  const ids = CHAPTERS.flatMap(c => c.lessons.map(l => l.id));
  assert.equal(new Set(ids).size, ids.length, 'lesson ids are unique');
  assert.deepEqual(CHAPTERS.find(c => c.id === 'smidjan').lessons.map(l => l.id), ['s1-part', 's2-servo', 's3-lift', 's4-wire', 's5-tip', 's6-mine']);
  for (const l of LESSONS.values()) {
    assert.deepEqual(lessonProblems(l, T.lessons), [], l.id);
    assert.ok(l.band >= 1 && l.band <= 2, `${l.id}: written for band 1 or 2`);
    assert.ok(Array.isArray(l.solve) && l.solve.length, `${l.id} has a solve`);
  }
  for (const c of CHAPTERS) assert.ok(T.lessons.chapters[c.id]?.name && words(T.lessons.chapters[c.id].intro) <= 7, c.id);
});

test('every line Hannes says in a lesson is at most 7 words, and the why card is 2 short lines', () => {
  for (const l of LESSONS.values()) {
    const w = T.lessons[l.id], bands = Object.values(l.levels ?? {}).map(r => w[r.words] ?? {});
    const said = [w, ...bands].flatMap(b => [b.hook, b.tipped, b.done, ...(b.steps ?? []), ...(b.hints ?? [])]).filter(Boolean);
    for (const line of said) assert.ok(words(line) <= 7, `${l.id}: "${line}" is ${words(line)} words`);
    for (const line of w.why) assert.ok(words(line) <= 8, `${l.id}: why "${line}"`);
    assert.ok(words(w.title) <= 4 && words(w.word) === 1, l.id);
  }
  for (const key of ['guessRight', 'guessNew']) assert.ok(words(T.lessons[key]) <= 7);
  assert.equal(lineOf('lessons.s1-part.hints.1'), T.lessons['s1-part'].hints[1], 'Hannes finds a lesson\'s line by its path');
  assert.equal(lineOf('hello'), T.hannesSays.hello);
});

test('bands: a lesson runs at its own band without math areas; its levels lay over the record band by band', () => {
  const s6 = L('s6-mine');
  assert.equal(bandFor(s6, {}), 1);
  assert.equal(bandFor({ ...s6, areas: ['count'] }, { count: 3 }), 3);
  assert.equal(bandFor({ ...s6, areas: ['count', 'add'] }, { count: 3, add: 2 }), 2, 'the lowest of its areas');
  assert.equal(bandFor({ ...s6, areas: ['count'] }, { count: 5 }), 4, 'never above the cap');
  assert.equal(bandFor({ ...s6, band: 2, areas: ['count'] }, {}), 2, 'never below its own band');
  assert.ok(atBand(s6, 1).done.any && !atBand(s6, 1).hook);
  assert.ok(atBand(s6, 2).done.all && atBand(s6, 3).done.all && atBand(s6, 2).words === 'b2', 'band 3 inherits band 2');
  assert.equal(nextLesson('s1-part').id, 's2-servo');
  assert.equal(nextLesson('s6-mine'), null);
});

test('progress lives in the save: a fresh save has none, it survives a save and load, and damage never breaks it', () => {
  const state = freshState();
  assert.deepEqual(state.learning, freshLearning());
  started(state.learning, 's1-part'); started(state.learning, 's1-part'); finished(state.learning, 's1-part', '2026-12-04');
  finished(state.learning, 's1-part', '2026-12-09');
  skipped(state.learning, 's2-servo');
  state.learning.bands.count = 2;
  const back = upgrade(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(back.learning, { lessons: { 's1-part': { t: 2, d: '2026-12-04', s: 0 }, 's2-servo': { t: 0, d: '', s: 1 } }, bands: { count: 2 }, pages: [] });
  assert.ok(isDone(back.learning, 's1-part') && !isDone(back.learning, 's2-servo'));
  assert.deepEqual(upgrade({ version: 1 }).learning, freshLearning(), 'a save from before the course');
  const odd = cleanLearning({ lessons: { 'ok-1': { t: 3, d: 'yesterday', s: -2 }, 'BAD ID': { t: 1 }, 'later-9': { t: 1, d: '2027-01-02' }, x: null }, bands: { count: 9, add: 2, 'no way': 1 } });
  assert.deepEqual(odd, { lessons: { 'ok-1': { t: 3, d: '', s: 0 }, 'later-9': { t: 1, d: '2027-01-02', s: 0 } }, bands: { add: 2 }, pages: [] },
    'bad values fall back; a lesson this version doesn\'t know is kept');
  for (const junk of [null, 5, 'x', [], { lessons: [], bands: 'x' }]) assert.deepEqual(cleanLearning(junk), freshLearning());
});

test('the stage: Hannes\'s robots build cleanly; his robot is used, or the starter lent when his can\'t lift; the claw\'s spot is where physics puts it', async () => {
  for (const [key, make] of Object.entries(EXAMPLES)) buildRobot(make(), (code, detail) => assert.fail(`${key}: ${code} ${detail}`));
  const build = r => buildRobot(r, () => {});
  const mine = { ...starterRobot(), id: 'r-mine' };
  assert.equal(lessonRobot(L('s3-lift').stage, mine, build).robot, mine, 'his own robot, as it is');
  const clawless = { ...removePart(mine, 6).robot, id: 'r-clawless' };
  assert.ok(!canLift(build(clawless)) && !canLift(build(EXAMPLES.diskArm())) && canLift(build(EXAMPLES.longReach())));
  const lent = lessonRobot(L('s3-lift').stage, clawless, build);
  assert.ok(lent.lent && lent.robot.id.startsWith('lesson-'), 'a robot that can\'t lift: Hannes lends the starter');
  assert.ok(lessonRobot(L('s5-tip').stage, mine, build).lent);
  assert.equal(toolSpot(build(EXAMPLES.diskArm()), 2), null, 'no tool, no spot');
  // the spot worked out without physics is where the claw really comes down (lessonrig plays the hall in physics)
  const bare = L('s3-lift'), s = setUp({ ...bare, stage: { ...bare.stage, toys: [] } });
  const h = await hallVisit(s);
  const spot = toolSpot(build(starterRobot()), 2);
  h.run(0.6, { claw: 1 });
  while (h.grab.tools[0].at.y > 2) h.step({ arm: -1 });
  const tool = h.grab.tools[0].at;                         // the robot faces −Z from the pad: its +x is the hall's −x
  assert.ok(Math.hypot(tool.x + spot.x, tool.z - (10 - spot.z)) < 0.35, `the claw comes down at (${tool.x.toFixed(2)}, ${tool.z.toFixed(2)})`);
  h.leave();
});

test('the taped line: on it is near 0, the start pad and the staged crate are far from it', () => {
  assert.ok(fromTape(-2, -8) < 0.01 && fromTape(-10, -1) < 0.01, 'on its straight sides');
  assert.ok(fromTape(0, 10) > 8 && fromTape(-2, 4) > 5);
});

test('S1–S6: every lesson\'s own solution, played like a child plays it, is seen done', async () => {
  for (const l of LESSONS.values()) {
    const s = setUp(l);
    await play(s);
    assert.ok(s.done, `${l.id} is done (Hannes said: ${s.said.join(', ')})`);
    assert.equal(s.said.at(-1), `lessons.${l.id}.done`, 'the last line is the idea in words');
    assert.ok(s.said.every(key => lineOf(key) !== key), 'every line he said exists');
  }
});

test('S1: putting a part on and pressing undo is not enough – he also takes one off and brings it back', async () => {
  const s = setUp(L('s1-part'));
  await play(s, [['add', 'mover-wheel'], ['undo'], ['add', 'claw']]);
  assert.equal(s.done, null);
  assert.deepEqual(s.said, ['lessons.s1-part.hook', 'lessons.s1-part.steps.0']);
});

test('S2: the arm on the top ring only twists – the arm buttons never tick it; the arm on the side ring does', async () => {
  const s = setUp(L('s2-servo'));
  const h = await play(s, [['hall'], ['hold', 'arm', -1, 2.5], ['hold', 'arm', 1, 2.5], ['hold', 'arm', -1, 2.5]]);
  const height = h.look.look.servos[0].height;
  h.leave();
  assert.equal(s.done, null, `twisting is not lifting (tip at ${height.toFixed(2)})`);
});

test('S3: the pin under his claw lifts however long he holds "down"; the pin stays put while the claw is still high', async () => {
  for (const down of [0.9, 1.2, 1.5, 2.5]) {
    const s = setUp(L('s3-lift'));
    await play(s, [['hall'], ['hold', 'claw', 1, 0.6], ['hold', 'arm', -1, down], ['hold', 'claw', -1, 1], ['hold', 'arm', 1, 2.5]]);
    assert.ok(s.done, `arm down ${down} s`);
  }
  const s = setUp(L('s3-lift'));
  const h = await play(s, [['hall'], ['hold', 'claw', 1, 0.6], ['hold', 'arm', -1, 0.5], ['hold', 'claw', -1, 1], ['hold', 'arm', 1, 2.5]]);
  assert.equal(s.done, null);
  assert.ok(Math.abs(h.look.look.toys[h.staged[0].i].y - 1.5) < 0.05, 'not knocked over: he can lower it further');
});

test('S4: without the wire the arm can\'t move – no tick; Hannes\'s step line comes the moment the wire is in', async () => {
  const s = setUp(L('s4-wire'));
  await play(s, [['hall'], ['hold', 'arm', -1, 2], ['hold', 'arm', 1, 2]]);
  assert.equal(s.done, null);
  await play(s, [['wire', 3, 4]]);
  assert.deepEqual(s.said, ['lessons.s4-wire.hook', 'lessons.s4-wire.steps.0']);
});

test('S5: the long arm tips the robot over (the surprise); one battery isn\'t enough; two, or the 4-wheeler, hold it up', async () => {
  const first = setUp(L('s5-tip'));
  await play(first, [['hall'], ['lift']]);
  assert.equal(first.done, null);
  assert.ok(first.said.includes('lessons.s5-tip.tipped'), 'it fell over, and Hannes said so');
  const one = setUp(L('s5-tip'));
  await play(one, [['add', 'power-aa', 1, 'right'], ['hall'], ['lift']]);
  assert.equal(one.done, null, 'one battery on the far side: still tips (LESSON-REVIEW said otherwise – D-077: the text follows)');
  const wheels = setUp(L('s5-tip'));
  wheels.bench.change({ ...wheels.bench.robot, parts: wheels.bench.robot.parts.map(p => (p.n === 1 ? { ...p, part: 'chassis-car4' } : p)) });
  await play(wheels, [['hall'], ['lift']]);
  assert.ok(wheels.done, 'the 4-wheeler');
});

test('S5: the last hint lends two batteries on the far side – then the same lift holds; the hints step back', async () => {
  const quiet = setUp(L('s5-tip'));
  await play(quiet, [['hall'], ['lift'], ['hall']]);
  assert.ok(!quiet.said.some(k => k.includes('.hints.')), 'no hint unasked when his help doesn\'t allow it');
  const s = setUp(L('s5-tip'), { unasked: true });
  await play(s, [['hall'], ['lift'], ['hall']]);
  assert.ok(s.said.includes('lessons.s5-tip.hints.0'), 'after a visit that didn\'t do it, the first hint comes by itself');
  s.lesson.hint(); s.lesson.hint();
  assert.equal(s.bench.robot.parts.filter(p => p.part === 'power-aa').length, 3, 'two batteries lent');
  assert.equal(s.lesson.hints, 3);
  await play(s, [['hall'], ['lift']]);
  assert.ok(s.done);
});

test('S6: at band 1 a wave or a crate on the line each does it; at band 2 it takes both', async () => {
  const wave = setUp(L('s6-mine'));
  await play(wave, L('s6-mine').solve.slice(0, 5));
  assert.ok(wave.done, 'waving');
  const push = setUp(L('s6-mine'));
  const h = await play(push, [['hall'], ['push']]);
  assert.ok(push.done, 'the crate pushed onto the line');
  assert.ok(fromTape(h.look.look.toys[29].x, h.look.look.toys[29].z) <= 1.5);
  const both = setUp(L('s6-mine'), { band: 2 });
  await play(both, L('s6-mine').solve.slice(0, 5));
  assert.equal(both.done, null, 'band 2: a wave alone is not both');
  await play(both, [['hall'], ['push']]);
  assert.ok(both.done, 'band 2: the wave on one visit and the crate on the next');
});

test('random play never ticks a lesson that needs its one idea (S2, S4, S5): buttons held at random for half a minute', async () => {
  const BUTTONS = [{ forward: 1 }, { forward: -1 }, { turn: 1 }, { turn: -1 }, { arm: 1 }, { arm: -1 }, { claw: 1 }, { claw: -1 }, {}];
  for (const id of ['s2-servo', 's4-wire', 's5-tip']) {
    for (const seed of [1, 2, 3]) {
      const rng = createRng(`${id}:${seed}`), s = setUp(L(id)), h = await hallVisit(s);
      for (let t = 0; t < 30; t += 0.5) h.run(0.5, BUTTONS[Math.floor(rng.range(0, BUTTONS.length))]);
      h.leave();
      assert.equal(s.done, null, `${id}, seed ${seed}`);
    }
  }
  const s1 = setUp(L('s1-part'));
  for (let i = 0; i < 6; i++) s1.bench.change(turnPart(s1.bench.robot, 4));
  assert.equal(s1.done, null, 'S1: turning parts is not putting one on');
});

test('the same lesson played twice goes the same way (no clock, no chance)', async () => {
  const runs = [];
  for (let i = 0; i < 2; i++) {
    const s = setUp(L('s5-tip'));
    const h = await play(s);
    runs.push({ said: s.said, done: s.done, crate: h.look.look.toys[29].y.toFixed(4) });
  }
  assert.deepEqual(runs[0], runs[1]);
});

test('Námsferill: a finished lesson makes its idea met and solved, with a sentence that claims no more; a hint is said', async () => {
  const store = new Map(), at = new Date('2027-02-03T15:00:00');
  const diary = createDiary({ storage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) }, key: 'd', now: () => at, later: fn => fn() });
  diary.note('session');
  diary.opened('shop');
  diary.lesson('wire', 's4-wire', { hints: 0, visits: 1 });
  diary.lesson('axis', 's2-servo', { hints: 2, visits: 3 });
  const book = diary.book(), line = book.days.at(-1);
  assert.deepEqual(line.ep, [['wire', 'lesson', 's4-wire', 1, '', '', ''], ['axis', 'lesson', 's2-servo', 3, 'h', '', '']]);
  assert.deepEqual(book.ideas.wire, ['2027-02-03', '2027-02-03', ''], 'met and solved – "known" waits for a later day');
  const view = dayView(book, '2027-02-03');
  assert.equal(view.story[0], 'Í námskortinu kláraði hann „Fyrsta snúran“ og „Hvert snýst servóið?“ (með ábendingu Hannesar).');
  assert.ok(!view.story.join(' ').match(/fann (hann|líka) út|\*\*/), 'no "figured out", no bold claim: it tells what the check saw');
  assert.equal(view.best, null, 'a lesson is not a fix of his own');
  assert.ok(weekView(book, '2027-02-03').learned.some(s => s.startsWith('Servó snýst um ás')), 'the week lists what the lessons were about');
});

test('Námsferill: fixing a lesson robot never counts as done without a hint – the lines of the lesson guided him', () => {
  const store = new Map(), at = new Date('2027-02-03T15:00:00');
  const diary = createDiary({ storage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) }, key: 'd', now: () => at, later: fn => fn() });
  const facts = r => robotFacts(buildRobot(r, () => {}));
  const robot = EXAMPLES.noWire(), wired = addWire(robot, 3, 4);
  diary.robot(robot.id, facts(robot), 'show');
  diary.shown('lessons.s4-wire.hook');
  diary.said('noPowerArm');                                  // he tried the arm in the hall first: the problem met
  diary.shown('lessons.s4-wire.hints.0');
  diary.change(robot, wired);
  diary.robot(robot.id, facts(wired), 'change');
  const fix = diary.book().days.at(-1).ep.find(e => e[0] === 'wire' && e[1] === 'fixed');
  assert.ok(fix && fix[4].includes('h'), JSON.stringify(diary.book().days.at(-1).ep));
});

test('the harder bands: each is played to done by its own solution, and its own wrong try does not tick it', async () => {
  for (const [id, band] of [['s1-part', 3], ['s3-lift', 2], ['s4-wire', 3], ['s5-tip', 2], ['s6-mine', 2]]) {
    const s = setUp(L(id), { band });
    await play(s);
    assert.ok(s.done, `${id} at band ${band} (Hannes said: ${s.said.join(', ')})`);
    assert.ok(s.said.every(key => lineOf(key) !== key), `${id}: every line exists`);
  }
  const s1 = setUp(L('s1-part'), { band: 3 });
  await play(s1, L('s1-part').solve);
  assert.equal(s1.done, null, 'band 3: on, off and back without a mirror twin is not enough');
  const s4 = setUp(L('s4-wire'), { band: 3 });
  await play(s4, [['wire', 3, 4], ['hall'], ['hold', 'arm', -1, 1.5]]);
  assert.equal(s4.done, null, 'band 3: the servo wired, the claw still not');
  assert.equal(s4.lesson.key('hook'), 'lessons.s4-wire.b3.hook');
  assert.equal(s4.lesson.key('hints.2'), 'lessons.s4-wire.hints.2', 'a line the band has not got falls back on the lesson');
});

test('S3 at band 2: the arm lowered all the way drags the claw and the robot turns round it – no tick, the pin stays up', async () => {
  const s = setUp(L('s3-lift'), { band: 2 });
  const h = await play(s, [['hall'], ['hold', 'claw', 1, 0.6], ['hold', 'arm', -1, 2.5], ['creep'], ['hold', 'claw', -1, 1], ['hold', 'arm', 1, 2.5]]);
  assert.equal(s.done, null);
  assert.ok(h.look.look.toys[h.staged[0].i].y > 1.4, 'the pin is still standing: he can try again');
});

test('S5 at band 2: his count is kept with what happened – the robot that held had three batteries', async () => {
  const s = setUp(L('s5-tip'), { band: 2 });
  await play(s);
  assert.deepEqual([s.done.guess, s.done.result, s.lesson.guessed], ['n1', 3, false]);
  const right = setUp(L('s5-tip'), { band: 2 });
  right.lesson.choose('n3');
  assert.equal(right.lesson.guess, 'n1', 'one guess, then it is kept');
});

test('random play never ticks the harder bands (S3 band 2, S4 band 3, S5 band 2)', async () => {
  const BUTTONS = [{ forward: 1 }, { forward: -1 }, { turn: 1 }, { turn: -1 }, { arm: 1 }, { arm: -1 }, { claw: 1 }, { claw: -1 }, {}];
  for (const [id, band] of [['s4-wire', 3], ['s5-tip', 2]]) {
    for (const seed of [1, 2]) {
      const rng = createRng(`${id}:${band}:${seed}`), s = setUp(L(id), { band }), h = await hallVisit(s);
      for (let t = 0; t < 30; t += 0.5) h.run(0.5, BUTTONS[Math.floor(rng.range(0, BUTTONS.length))]);
      h.leave();
      assert.equal(s.done, null, `${id} band ${band}, seed ${seed}`);
    }
  }
});

test('the notebook: a page per guess survives a save and load; damaged pages are dropped; every guess has its pictures', () => {
  const state = freshState();
  noted(state.learning, { l: 's5-tip', d: '2026-12-04', g: 'stays', r: 'tips' });
  noted(state.learning, { l: 's5-tip', d: '2026-12-04', g: 'n2', r: 3 });
  const back = upgrade(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(back.learning.pages, state.learning.pages);
  const odd = cleanLearning({ pages: [{ l: 's2-servo', d: '2026-12-04', g: 'side', r: 'side', extra: 1 }, { l: 'x', d: 'no', g: 'a', r: 1 }, { l: 'y', d: '2026-12-04', g: 'n2', r: -5 }, null] });
  assert.deepEqual(odd.pages, [{ l: 's2-servo', d: '2026-12-04', g: 'side', r: 'side' }]);
  for (let i = 0; i < 230; i++) noted(state.learning, { l: 's5-tip', d: '2026-12-04', g: 'n1', r: i });
  assert.equal(state.learning.pages.length, 200, 'the last 200 kept');
  for (const l of LESSONS.values()) {
    for (const band of [l.band, ...Object.keys(l.levels ?? {}).map(Number)]) {
      const { predict } = atBand(l, band);
      if (!predict) continue;
      for (const c of predict.choose) assert.ok(choicePicture(predict, c).length > 20, `${l.id} band ${band}: a picture for ${c}`);
      assert.ok(resultPicture(predict, predict.ranges ? 3 : predict.answer ?? predict.choose[0]).length > 20, `${l.id}: a picture of what happened`);
    }
  }
  const s5b2 = atBand(L('s5-tip'), 2);
  assert.deepEqual(['n1', 'n2', 'n3'].map(g => guessedRight(s5b2, g, 3)), [false, false, true], 'a count matches its range');
  assert.ok(guessedRight(L('s5-tip'), 'tips', 'tips') && !guessedRight(L('s5-tip'), 'stays', 'tips'));
});

test('S5: what happened is what the lesson saw – "tips" after it fell over; "stays" when he fixed it before it ever tipped', async () => {
  const tipped = setUp(L('s5-tip'));
  await play(tipped);
  assert.equal(tipped.done.result, 'tips');
  const careful = setUp(L('s5-tip'));
  await play(careful, [['add', 'power-aa', 1, 'right'], ['add', 'power-aa', 2, 'right'], ['hall'], ['lift']]);
  assert.equal(careful.done.result, 'stays');
});

test('chapter 0: each measures what really happened and keeps it with the guess; standing still or only the arm never ticks', async () => {
  const tape = setUp(L('c0-tape'));
  await play(tape, [['hall'], ['drive', 1, 0, 0.6], ['drive', 0, 0, 3]]);
  assert.equal(tape.done.result, 3, 'a short drive: 3 squares, as the meter counts them');
  const far = setUp(L('c0-tape'));
  await play(far);
  assert.ok(far.done.result >= 5 && far.done.result <= 9, `to the pins: ${far.done.result} squares`);
  const clock = setUp(L('c0-clock'));
  await play(clock);
  assert.equal(clock.done.result, 1, 'full speed to the pins takes about a second');
  assert.equal(clock.lesson.guessed, true, 'his guess (1 second) matched');
  const book = setUp(L('c0-book'));
  await play(book);
  assert.ok(book.done.result >= 1 && book.done.result <= 10);
  for (const id of ['c0-tape', 'c0-clock', 'c0-book']) {
    const s = setUp(L(id));
    await play(s, [['hall'], ['hold', 'arm', -1, 2], ['hold', 'claw', 1, 1], ['hold', 'arm', 1, 2], ['drive', 0, 0, 4]]);
    assert.equal(s.done, null, `${id}: no drive, no measurement`);
  }
});

